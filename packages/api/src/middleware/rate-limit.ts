import { rateLimitedError, type ActorContext } from "@openministry/core";
import type { AppDeps } from "@openministry/core";

export async function enforceRateLimit(
  deps: AppDeps,
  actor: ActorContext,
  action: string,
  limit = 10,
  windowSeconds = 60,
): Promise<void> {
  const result = await deps.rateLimiter.check(`${action}:${actor.userId}`, limit, windowSeconds);
  if (!result.allowed) throw rateLimitedError(result.retryAfterSeconds);
}
