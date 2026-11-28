import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { auth } from "@/lib/auth";
import { isBootstrapSuperAdminEmail, isSuperAdminRole } from "@/lib/platform/super-admin-emails";
import {
  createActorContext,
  createAppDeps,
  PLATFORM_STATEMENTS,
  scopesForChurchRole,
  systemClock,
  type ActorContext,
  type AppDeps,
  type PlatformRole,
  type PlatformStatement,
} from "@openministry/core";
import type { ResolvedIdentity } from "@openministry/api";

type SessionLike = {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified?: boolean | null;
    role?: string | null;
    phone?: string | null;
    birthday?: string | null;
    tourCompleted?: boolean | null;
  };
  session: {
    activeOrganizationId?: string | null;
    impersonatedBy?: string | null;
  };
};

const CHURCH_ROLES = ["owner", "admin", "member"] as const;
const toChurchRole = (role: string | null | undefined): ActorContext["role"] =>
  CHURCH_ROLES.includes(role as (typeof CHURCH_ROLES)[number])
    ? (role as ActorContext["role"])
    : "member";

/**
 * Read-through bridge: identity, memberships, organization and platform grants
 * come from the real session/database. Domain repositories are seeded from
 * those rows; persistence of v1 mutations is still handled by the existing
 * Server Actions until the Drizzle adapters land.
 */
export async function createV1Context(request: Request): Promise<{
  deps: AppDeps;
  identity: ResolvedIdentity | null;
}> {
  const session = (await auth.api.getSession({
    headers: request.headers,
    query: { disableCookieCache: true },
  })) as SessionLike | null;

  if (!session) return { deps: createAppDeps(), identity: null };

  const userId = session.user.id;
  const activeOrganizationId = session.session.activeOrganizationId ?? null;
  const membershipRows = await db.query.member.findMany({
    where: eq(schema.member.userId, userId),
    with: { organization: true },
  });
  const activeMembership = membershipRows.find(
    (item) => item.organizationId === activeOrganizationId,
  );
  const churchRole = toChurchRole(activeMembership?.role);

  const isBootstrapped =
    Boolean(session.user.emailVerified) && isBootstrapSuperAdminEmail(session.user.email);
  const platformRole: PlatformRole =
    isSuperAdminRole(session.user.role) || isBootstrapped
      ? "super_admin"
      : session.user.role === "admin"
        ? "admin"
        : "user";

  const permissionChecks = await Promise.all(
    PLATFORM_STATEMENTS.map(async (statement: PlatformStatement) => {
      const result = await auth.api.userHasPermission({
        body: { userId, permissions: { platform: [statement] } },
        headers: request.headers,
      });
      return result.success ? statement : null;
    }),
  );
  const platformStatements = permissionChecks.filter(
    (value): value is PlatformStatement => value !== null,
  );

  const identity: ResolvedIdentity = {
    actor: createActorContext({
      userId,
      email: session.user.email,
      organizationId: activeMembership?.organizationId ?? null,
      role: churchRole,
      scopes: scopesForChurchRole(churchRole),
      authType: "session",
      impersonatorId: session.session.impersonatedBy ?? undefined,
      requestId: crypto.randomUUID(),
    }),
    platformRole,
    platformStatements,
  };

  const organizations = membershipRows.map((item) => ({
    id: item.organizationId,
    name: item.organization.name,
    slug: item.organization.slug,
    createdAt: item.organization.createdAt,
  }));
  const invitations = activeOrganizationId
    ? await db.query.invitation.findMany({
        where: eq(schema.invitation.organizationId, activeOrganizationId),
      })
    : [];
  const plans = await db.query.platformPlan.findMany();
  const platformOrganizations = await db.query.organizationPlatformSettings.findMany();

  const deps = createAppDeps(
    { clock: systemClock },
    {
      users: [
        {
          id: userId,
          name: session.user.name,
          email: session.user.email,
          tourCompleted: Boolean(session.user.tourCompleted),
          phone: session.user.phone ?? null,
          birthday: session.user.birthday ?? null,
        },
      ],
      memberships: membershipRows.map((item) => ({
        organizationId: item.organizationId,
        organizationName: item.organization.name,
        userId,
        role: toChurchRole(item.role),
      })),
      invitations: invitations.map((item) => ({
        id: item.id,
        organizationId: item.organizationId,
        organizationName:
          organizations.find((org) => org.id === item.organizationId)?.name ?? "",
        email: item.email,
        role: item.role === "admin" ? ("admin" as const) : ("member" as const),
        status: normalizeInvitationStatus(item.status),
        expiresAt: item.expiresAt,
        inviterId: item.inviterId,
        createdAt: item.createdAt,
      })),
      organizations,
      platform: {
        organizations: platformOrganizations.map((item) => ({
          id: item.organizationId,
          name: organizations.find((org) => org.id === item.organizationId)?.name ?? item.organizationId,
          slug: organizations.find((org) => org.id === item.organizationId)?.slug ?? item.organizationId,
          planId: item.planId,
          memberCount: membershipRows.filter((row) => row.organizationId === item.organizationId).length,
          createdAt: new Date(0),
        })),
        plans: plans.map((plan) => ({
          id: plan.id,
          name: plan.name,
          features: (plan.featuresJson ?? {}) as Record<string, unknown>,
        })),
      },
    },
  );

  return { deps, identity };
}

function normalizeInvitationStatus(status: string): "pending" | "accepted" | "canceled" | "expired" {
  if (status === "accepted" || status === "expired") return status;
  if (status === "canceled" || status === "rejected") return "canceled";
  return "pending";
}
