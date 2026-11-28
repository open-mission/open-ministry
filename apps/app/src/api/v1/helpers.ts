import { InMemoryRateLimiter } from "@openministry/core";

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
