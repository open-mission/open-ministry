import "server-only";

import { auth } from "@/lib/auth";
import { getRedisClient } from "@/lib/queue";
import type { ImpersonationPort, RateLimitPort } from "@openministry/core";

import { sharedFallbackLimiter } from "../helpers";

/** Redis-backed when configured; otherwise a shared in-process store (never recreated per request). */
export function createSharedRateLimitPort(): RateLimitPort {
  const redis = getRedisClient();
  if (!redis) return sharedFallbackLimiter;
  return {
    async check(key, limit, windowSeconds) {
      try {
        const [count] = await redis
          .multi()
          .incr(key)
          .expire(key, windowSeconds, "NX")
          .exec();
        const attempts = Number(count ?? 1);
        if (attempts <= limit) {
          return { allowed: true, remaining: Math.max(0, limit - attempts), retryAfterSeconds: 0 };
        }
        return { allowed: false, remaining: 0, retryAfterSeconds: windowSeconds };
      } catch (error) {
        console.error("[api] rate limit storage unavailable; failing closed", error);
        return { allowed: false, remaining: 0, retryAfterSeconds: 60 };
      }
    },
  };
}

/** Better Auth owns the impersonation cookie through the nextCookies() plugin. */
export function createBetterAuthImpersonationPort(request: Request): ImpersonationPort {
  return {
    async start({ targetUserId }) {
      const result = (await auth.api.impersonateUser({
        body: { userId: targetUserId },
        headers: request.headers,
      })) as unknown as {
        session?: { expiresAt?: Date | string };
        expiresAt?: Date | string;
      };
      const raw =
        result?.session?.expiresAt ?? result?.expiresAt ?? new Date(Date.now() + 15 * 60 * 1000);
      return {
        sessionToken: null,
        expiresAt: raw instanceof Date ? raw : new Date(raw),
        cookieManagedByHost: true,
      };
    },
    async stop() {
      await auth.api.stopImpersonating({ headers: request.headers });
    },
  };
}
