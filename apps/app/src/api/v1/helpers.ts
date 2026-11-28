import { InMemoryRateLimiter } from "@openministry/core";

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

export function readSessionToken(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === "better-auth.session_token") return decodeURIComponent(rest.join("="));
  }
  return null;
}
