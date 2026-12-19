import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { auth } from "@/lib/auth";
import { isBootstrapSuperAdminEmail, isSuperAdminRole } from "@/lib/platform/super-admin-emails";
import {
  createActorContext,
  createAppDeps,
  PLATFORM_STATEMENTS,
  scopesForChurchRole,
  scopesForPlatformRole,
  systemClock,
  type ActorContext,
  type AppDeps,
  type PlatformRole,
  type PlatformStatement,
} from "@openministry/core";
import type { ResolvedIdentity } from "@openministry/api";

import {
  createDrizzleAuditPort,
  createDrizzleAuthRepository,
  createDrizzleOrganizationRepository,
  createDrizzleSettingsRepository,
  createDrizzlePermissionRepository,
  createDrizzlePlatformRepository,
  createDrizzlePeopleRepository,
  createDrizzleDepartmentRepository,
  createDrizzleAvailabilityRepository,
  createDrizzleEventRepository,
  createDrizzleScheduleRepository,
  createDrizzlePlanRepository,
  createDrizzleAttendanceRepository,
  createDrizzleSongRepository,
  createOfflineBundleAdapter,
  createCalendarFeedAdapter,
  createPlanPdfAdapter,
  createDrizzleRehearsalAlertsPort,
  createDrizzleWhatsappLogsPort,
  createDrizzleSongUsagePort,
} from "./adapters/drizzle";
import { createAppCalendarAdapter } from "./adapters/calendar";
import { createLyricsSearchAdapter } from "./adapters/lyrics";
import { createYouVersionAdapter } from "./adapters/youversion";
import { createHostChannels } from "./adapters/channels";
import { createDrizzleCommunicationRepository } from "./adapters/drizzle/wave5-communication";
import { createDrizzleTaskRepository } from "./adapters/drizzle/wave5-tasks";
import { createDrizzleJobRepository } from "./adapters/drizzle/wave5-jobs";
import { createDrizzleStorageAdapter } from "./adapters/drizzle/wave5-media";
import { resolveBearerIdentity } from "./adapters/bearer";
import { toChurchRole } from "./helpers";
import {
  createBetterAuthImpersonationPort,
  createPlanPdfJobPort,
  createSharedRateLimitPort,
} from "./adapters/runtime";

type SessionLike = {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified?: boolean | null;
    role?: string | null;
  };
  session: {
    id: string;
    activeOrganizationId?: string | null;
    impersonatedBy?: string | null;
  };
};

/** Real session + Drizzle repositories for every Onda 1 operation. */
export async function createV1Context(request: Request): Promise<{
  deps: AppDeps;
  identity: ResolvedIdentity | null;
}> {
  const session = (await auth.api.getSession({
    headers: request.headers,
    query: { disableCookieCache: true },
  })) as SessionLike | null;

  // A signed Better Auth JWT (or API key) is verified against persisted JWKS.
  // The claim `org_id` is only used after confirming an active membership.
  const bearer = session ? null : await resolveBearerIdentity(request);

  // Anonymous visitors still need the real plan, planPdf, calendarFeed and rateLimiter
  // adapters for /share/plans/{token}* and /calendar/feed/{token}; every other module
  // stays unavailable because no identity is resolved.
  if (!session && !bearer) {
    return {
      deps: createAppDeps({
        clock: systemClock,
        plans: createDrizzlePlanRepository(),
        planPdf: createPlanPdfAdapter(),
        calendarFeed: createCalendarFeedAdapter(),
        rateLimiter: createSharedRateLimitPort(),
      }),
      identity: null,
    };
  }

  const userId = session?.user.id ?? bearer!.userId;
  // Membership is resolved from verified session context, never from a raw body/query value.
  const memberships = session
    ? await db
        .select({
          organizationId: schema.member.organizationId,
          role: schema.member.role,
          personId: schema.person.id,
        })
        .from(schema.member)
        .leftJoin(
          schema.person,
          and(
            eq(schema.person.organizationId, schema.member.organizationId),
            eq(schema.person.userId, schema.member.userId),
          ),
        )
        .where(eq(schema.member.userId, userId))
    : [];
  const selectedMembership =
    memberships.find((item) => item.organizationId === session?.session.activeOrganizationId) ??
    (memberships.length === 1 ? memberships[0] : undefined);
  const activeOrganizationId = session
    ? (selectedMembership?.organizationId ?? null)
    : bearer!.organizationId;
  const churchRole: ActorContext["role"] = session
    ? toChurchRole(selectedMembership?.role)
    : bearer!.role;

  // Ministerial identity: person record plus department/leadership memberships.
  let personId: string | null = bearer?.personId ?? null;
  let departmentIds: readonly string[] = bearer?.departmentIds ?? [];
  let ledDepartmentIds: readonly string[] = bearer?.ledDepartmentIds ?? [];
  if (session && activeOrganizationId) {
    personId = selectedMembership?.personId ?? null;
    if (personId) {
      const memberships = await db
        .select({
          departmentId: schema.departmentMember.departmentId,
          isLeader: schema.departmentMember.isLeader,
        })
        .from(schema.departmentMember)
        .innerJoin(
          schema.department,
          eq(schema.department.id, schema.departmentMember.departmentId),
        )
        .where(
          and(
            eq(schema.department.organizationId, activeOrganizationId),
            eq(schema.departmentMember.personId, personId),
          ),
        );
      departmentIds = memberships.map((item) => item.departmentId);
      ledDepartmentIds = memberships.filter((item) => item.isLeader).map((item) => item.departmentId);
    }
  }

  const isBootstrapped =
    Boolean(session?.user.emailVerified) && isBootstrapSuperAdminEmail(session?.user.email ?? null);
  const platformRole: PlatformRole = session
    ? isSuperAdminRole(session.user.role) || isBootstrapped
      ? "super_admin"
      : session.user.role === "admin"
        ? "admin"
        : "user"
    : // JWT callers never inherit platform elevation from a church role claim.
      "user";

  // #6: platform permission checks and platform table reads happen only for real operators.
  let platformStatements: readonly PlatformStatement[] = [];
  if (platformRole === "super_admin") {
    const checks = await Promise.all(
      PLATFORM_STATEMENTS.map(async (statement) => {
        const result = await auth.api.userHasPermission({
          body: { userId, permissions: { platform: [statement] } },
          headers: request.headers,
        });
        return result.success ? statement : null;
      }),
    );
    platformStatements = checks.filter((value): value is PlatformStatement => value !== null);
  }

  const identity: ResolvedIdentity = {
    actor: createActorContext({
      userId,
      email: session?.user.email ?? bearer!.email,
      emailVerified: Boolean(session?.user.emailVerified ?? bearer!.emailVerified),
      organizationId: activeOrganizationId,
      personId,
      role: churchRole,
      departmentIds,
      ledDepartmentIds,
      scopes: session
        ? [
            ...scopesForChurchRole(churchRole),
            ...(platformRole === "super_admin" ? scopesForPlatformRole(platformRole) : []),
          ]
        : bearer!.scopes,
      authType: session ? "session" : "bearer",
      sessionId: session?.session.id ?? null,
      impersonatorId: session?.session.impersonatedBy ?? undefined,
      requestId: crypto.randomUUID(),
    }),
    platformRole,
    platformStatements,
  };

  const clock = systemClock;
  // A verified session id is the only safe session locator: raw cookies may be
  // prefixed (`__Secure-`) or carry an HMAC signature that is not stored in DB.
  const operatorLookupNeeded = Boolean(session?.session.impersonatedBy);
  const deps: AppDeps = createAppDeps({
    clock,
    auth: createDrizzleAuthRepository(clock, session?.session.id ?? null),
    organizations: createDrizzleOrganizationRepository(),
    settings: createDrizzleSettingsRepository(),
    permissions: createDrizzlePermissionRepository(),
    people: createDrizzlePeopleRepository(),
    departments: createDrizzleDepartmentRepository(),
    availability: createDrizzleAvailabilityRepository(),
    events: createDrizzleEventRepository(),
    calendar: createAppCalendarAdapter(),
    calendarFeed: createCalendarFeedAdapter(),
    schedules: createDrizzleScheduleRepository(),
    plans: createDrizzlePlanRepository(),
    planPdf: createPlanPdfAdapter(),
    attendance: createDrizzleAttendanceRepository(),
    rehearsalAlerts: createDrizzleRehearsalAlertsPort(),
    songs: createDrizzleSongRepository(),
    songUsage: createDrizzleSongUsagePort(),
    lyrics: createLyricsSearchAdapter(),
    communication: createDrizzleCommunicationRepository(clock),
    whatsappLogs: createDrizzleWhatsappLogsPort(),
    offline: createOfflineBundleAdapter(),
    tasks: createDrizzleTaskRepository(clock),
    youVersion: createYouVersionAdapter(),
    jobs: createDrizzleJobRepository(),
    storage: createDrizzleStorageAdapter(),
    ...createHostChannels(),
    pdfJobs: createPlanPdfJobPort(),
    platform:
      platformRole === "super_admin" || operatorLookupNeeded
        ? createDrizzlePlatformRepository(activeOrganizationId, userId)
        : undefined,
    impersonation: createBetterAuthImpersonationPort(request),
    audit: createDrizzleAuditPort(clock),
    rateLimiter: createSharedRateLimitPort(),
  });

  return { deps, identity };
}
