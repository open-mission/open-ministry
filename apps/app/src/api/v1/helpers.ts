import {
  InMemoryRateLimiter,
  PUBLIC_SHARE_MAX_AGE_DAYS,
  scopesForChurchRole,
} from "@openministry/core";
import type { JWK } from "jose";

import { isBootstrapSuperAdminEmail } from "../../lib/platform/super-admin-emails";

/** Pure helpers shared by the v1 adapters — safe to unit test without server-only modules. */

/** One process-wide limiter; never recreated per request. */
export const sharedFallbackLimiter = new InMemoryRateLimiter();

export function toChurchRole(role: string | null | undefined): "owner" | "admin" | "member" {
  return role === "owner" || role === "admin" ? role : "member";
}

export function normalizeInvitationStatus(status: string): "pending" | "accepted" | "canceled" | "expired" {
  if (status === "accepted" || status === "expired") return status;
  if (status === "canceled" || status === "rejected") return "canceled";
  return "pending";
}

export function maskPlain(value: string): string {
  return value.length <= 4 ? "••••" : `••••${value.slice(-4)}`;
}

/** Banned users lose Bearer access until an explicit expiry in the past. */
export function isActiveBan(
  banned: boolean | null,
  banExpires: Date | null,
  now: Date = new Date(),
): boolean {
  return Boolean(banned && (!banExpires || banExpires.getTime() > now.getTime()));
}

/** A JWT org claim never silently falls back to another active membership. */
export function selectClaimedMembership<T extends { organizationId: string }>(
  memberships: readonly T[],
  claimedOrg: string | null,
): T | undefined {
  if (claimedOrg) return memberships.find((item) => item.organizationId === claimedOrg);
  return memberships.length === 1 ? memberships[0] : undefined;
}

/** Online song ids are opaque keys — never URLs, never client-controlled hosts. */
export function isValidExternalId(value: string): boolean {
  return /^[A-Za-z0-9_-]{1,80}$/.test(value);
}

/** A share without a timestamp is legacy and must fail closed. */
export function isPublicShareValid(updatedAt: Date | null, now: Date): boolean {
  if (!updatedAt) return false;
  const expires = new Date(updatedAt.getTime() + PUBLIC_SHARE_MAX_AGE_DAYS * 24 * 60 * 60 * 1000);
  return expires.getTime() >= now.getTime();
}

/** Stage/technical notes are never part of the anonymous /share payload. */
export function sanitizePublicItem<T extends { description: string | null }>(item: T): T {
  return { ...item, description: null };
}

/** Prevents `%` and `_` in user search input from becoming SQL LIKE wildcards. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

/** Bootstrap operators are protected from impersonation even before their role is persisted. */
export const isBootstrapTargetEmail = isBootstrapSuperAdminEmail;

/** Never expose ciphertext tails when decryption fails or the secret is absent. */
export function maskStoredSecret(
  secret: string | null | undefined,
  decrypt: (value: string) => string | null,
): string {
  if (!secret) return "••••";
  const plain = decrypt(secret);
  if (plain === null) return "••••";
  return plain.length <= 4 ? "••••" : `••••${plain.slice(-4)}`;
}

export type StoredJwkRow = {
  id: string;
  publicKey: string;
  alg?: string | null;
  expiresAt?: Date | null;
};

/** Hydrates Better Auth JWKS rows with `kid` (from `id`) and drops expired keys. */
export function toLocalJwksKeys(
  rows: readonly StoredJwkRow[],
  now: Date = new Date(),
): JWK[] {
  const keys: JWK[] = [];
  for (const row of rows) {
    if (row.expiresAt && row.expiresAt.getTime() <= now.getTime()) continue;
    try {
      const parsed = JSON.parse(row.publicKey) as JWK;
      if (!parsed || typeof parsed !== "object") continue;
      keys.push({
        ...parsed,
        kid: parsed.kid ?? row.id,
        ...(parsed.alg || !row.alg ? {} : { alg: row.alg }),
      });
    } catch {
      continue;
    }
  }
  return keys;
}

/** Builds signed JWT claims with verified church membership and least-privilege API scopes. */
export function buildJwtClaimsPayload<
  T extends { organizationId: string; role: string },
>({
  user,
  activeOrganizationId,
  memberships,
}: {
  user: { email: string; name: string };
  activeOrganizationId: string | null | undefined;
  memberships: readonly T[];
}): {
  email: string;
  name: string;
  org_id: string | null;
  scopes: string[];
} {
  const membership = selectClaimedMembership(
    memberships,
    activeOrganizationId ?? null,
  );
  if (!membership) {
    return {
      email: user.email,
      name: user.name,
      org_id: null,
      scopes: [],
    };
  }
  return {
    email: user.email,
    name: user.name,
    org_id: membership.organizationId,
    scopes: [...scopesForChurchRole(toChurchRole(membership.role))],
  };
}
