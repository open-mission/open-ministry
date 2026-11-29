import { InMemoryRateLimiter, PUBLIC_SHARE_MAX_AGE_DAYS } from "@openministry/core";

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
