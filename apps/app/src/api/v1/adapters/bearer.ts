import "server-only";

import { and, eq } from "drizzle-orm";
import { createLocalJWKSet, jwtVerify } from "jose";

import { db } from "@/db";
import * as schema from "@/db/schema";

import { isActiveBan, selectClaimedMembership } from "../helpers";

export interface BearerIdentity {
  readonly userId: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly organizationId: string | null;
  readonly role: "owner" | "admin" | "member";
  readonly personId: string | null;
  readonly departmentIds: readonly string[];
  readonly ledDepartmentIds: readonly string[];
  readonly scopes: readonly string[];
}

function toRole(role: string | null | undefined): BearerIdentity["role"] {
  return role === "owner" || role === "admin" ? role : "member";
}

/** Verifies a Better Auth JWT against the persisted JWKS; never trusts the org_id claim alone. */
export async function resolveBearerIdentity(request: Request): Promise<BearerIdentity | null> {
  const header = request.headers.get("authorization");
  const apiKey = request.headers.get("x-api-key");
  const token = header?.startsWith("Bearer ") ? header.slice(7).trim() : apiKey?.trim();
  if (!token) return null;

  try {
    const rows = await db.select().from(schema.jwks);
    const keys = rows
      .map((row) => {
        try {
          return JSON.parse(row.publicKey) as JsonWebKey;
        } catch {
          return null;
        }
      })
      .filter((key): key is JsonWebKey => key !== null);
    if (!keys.length) return null;

    const { payload } = await jwtVerify(token, createLocalJWKSet({ keys }), {
      audience: "openministry",
      algorithms: ["EdDSA", "ES256", "RS256"],
      requiredClaims: ["exp", "sub"],
    });
    const userId = typeof payload.sub === "string" ? payload.sub : null;
    if (!userId) return null;

    const user = await db.query.user.findFirst({
      where: eq(schema.user.id, userId),
    });
    if (!user || isActiveBan(user.banned, user.banExpires)) return null;

    const memberships = await db.query.member.findMany({
      where: eq(schema.member.userId, userId),
      with: { organization: true },
    });
    if (!memberships.length) return null;
    const claimedOrg = typeof payload.org_id === "string" ? payload.org_id : null;
    // A claimed organization is authoritative: never silently fall back to another tenant.
    const membership = selectClaimedMembership(memberships, claimedOrg);
    if (!membership) return null;
    const organizationId = membership.organizationId;

    const person = await db.query.person.findFirst({
      where: (row, { and }) =>
        and(eq(row.organizationId, organizationId), eq(row.userId, userId)),
    });
    let departmentIds: string[] = [];
    let ledDepartmentIds: string[] = [];
    if (person) {
      const rows = await db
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
            eq(schema.department.organizationId, organizationId),
            eq(schema.departmentMember.personId, person.id),
          ),
        );
      departmentIds = rows.map((row) => row.departmentId);
      ledDepartmentIds = rows.filter((row) => row.isLeader).map((row) => row.departmentId);
    }

    const rawScopes = payload.scopes;
    const scopes = Array.isArray(rawScopes)
      ? rawScopes.filter((scope): scope is string => typeof scope === "string")
      : [];

    return {
      userId,
      email: user.email,
      emailVerified: user.emailVerified,
      organizationId,
      role: toRole(membership.role),
      personId: person?.id ?? null,
      departmentIds,
      ledDepartmentIds,
      scopes,
    };
  } catch {
    return null;
  }
}
