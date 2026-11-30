import { rateLimitedError } from "../../../shared/errors";
import type { RateLimitPort } from "../../../shared/rate-limit";
import type { CalendarFeedPort, CalendarFeedResult } from "../ports";

export interface CalendarFeedDeps {
  readonly calendarFeed: CalendarFeedPort;
  readonly rateLimiter: RateLimitPort;
}

const FEED_TOKEN_REGEX = /^[A-Za-z0-9_-]{32,128}$/;

export async function getPersonalCalendarFeed(
  deps: CalendarFeedDeps,
  token: string,
  clientIp: string,
): Promise<CalendarFeedResult | null> {
  const decision = await deps.rateLimiter.check(`calendar-feed:${clientIp}`, 60, 60);
  if (!decision.allowed) throw rateLimitedError(decision.retryAfterSeconds);

  if (!FEED_TOKEN_REGEX.test(token)) return null;
  return deps.calendarFeed.loadByToken(token);
}
