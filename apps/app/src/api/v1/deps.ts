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
} from "./adapters/drizzle";
import { createLyricsSearchAdapter } from "./adapters/lyrics";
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

  // Anonymous visitors still need the real plan repository for /share/plans/{token};
  // every other module stays unavailable because no identity is resolved.
  if (!session) {
    return {
      deps: createAppDeps({ clock: systemClock, plans: createDrizzlePlanRepository() }),
      identity: null,
    };
  }

  const userId = session.user.id;
  // Membership is resolved from verified session context, never from a raw body/query value.
  const memberships = await db.query.member.findMany({
    where: eq(schema.member.userId, userId),
    with: { organization: true },
  });
  const selectedMembership =
    memberships.find((item) => item.organizationId === session.session.activeOrganizationId) ??
    (memberships.length === 1 ? memberships[0] : undefined);
  const activeOrganizationId = selectedMembership?.organizationId ?? null;
  const churchRole: ActorContext["role"] = toChurchRole(selectedMembership?.role);

  // Ministerial identity: person record plus department/leadership memberships.
  let personId: string | null = null;
  let departmentIds: readonly string[] = [];
  let ledDepartmentIds: readonly string[] = [];
  if (activeOrganizationId) {
    const person = await db.query.person.findFirst({
      where: and(
        eq(schema.person.organizationId, activeOrganizationId),
        eq(schema.person.userId, userId),
      ),
    });
    personId = person?.id ?? null;
    if (person) {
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
            eq(schema.departmentMember.personId, person.id),
          ),
        );
      departmentIds = memberships.map((item) => item.departmentId);
      ledDepartmentIds = memberships.filter((item) => item.isLeader).map((item) => item.departmentId);
    }
  }

  const isBootstrapped =
    Boolean(session.user.emailVerified) && isBootstrapSuperAdminEmail(session.user.email);
  const platformRole: PlatformRole =
    isSuperAdminRole(session.user.role) || isBootstrapped
      ? "super_admin"
      : session.user.role === "admin"
        ? "admin"
        : "user";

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
      email: session.user.email,
      emailVerified: Boolean(session.user.emailVerified),
      organizationId: activeOrganizationId,
      personId,
      role: churchRole,
      departmentIds,
      ledDepartmentIds,
      scopes: [
        ...scopesForChurchRole(churchRole),
        ...(platformRole === "super_admin" ? scopesForPlatformRole(platformRole) : []),
      ],
      authType: "session",
      impersonatorId: session.session.impersonatedBy ?? undefined,
      requestId: crypto.randomUUID(),
    }),
    platformRole,
    platformStatements,
  };

  const clock = systemClock;
  // A verified session id is the only safe session locator: raw cookies may be
  // prefixed (`__Secure-`) or carry an HMAC signature that is not stored in DB.
  const operatorLookupNeeded = Boolean(session.session.impersonatedBy);
  const deps: AppDeps = createAppDeps({
    clock,
    auth: createDrizzleAuthRepository(clock, session.session.id),
    organizations: createDrizzleOrganizationRepository(),
    permissions: createDrizzlePermissionRepository(),
    people: createDrizzlePeopleRepository(),
    departments: createDrizzleDepartmentRepository(),
    availability: createDrizzleAvailabilityRepository(),
    events: createDrizzleEventRepository(),
    schedules: createDrizzleScheduleRepository(),
    plans: createDrizzlePlanRepository(),
    attendance: createDrizzleAttendanceRepository(),
    songs: createDrizzleSongRepository(),
    lyrics: createLyricsSearchAdapter(),
    jobs: createPlanPdfJobPort(),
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
