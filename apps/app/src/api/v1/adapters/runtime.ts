import "server-only";

import { auth } from "@/lib/auth";
import { getQStashClient, getRedisClient, isQStashConfigured } from "@/lib/queue";
import type { ImpersonationPort, JobPort, RateLimitPort } from "@openministry/core";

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

/** PDF generation is queued in the host; core only knows the abstract JobPort. */
export function createPlanPdfJobPort(): JobPort {
  return {
    async enqueuePlanPdf({ eventId, organizationId }) {
      const qstash = isQStashConfigured() ? getQStashClient() : null;
      if (!qstash) {
        console.warn("[api] QStash not configured; PDF job acknowledged without queueing.");
        return { jobId: `pdf-${crypto.randomUUID()}` };
      }
      const baseUrl = process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
      const result = await qstash.publishJSON({
        url: `${baseUrl}/api/jobs/plan-pdf`,
        body: { eventId, organizationId },
      });
      return { jobId: result.messageId ?? `pdf-${crypto.randomUUID()}` };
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
