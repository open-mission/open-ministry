import "server-only";

import type { CalendarFeedPort } from "@openministry/core";

import { loadPersonalCalendarFeed } from "@/features/calendar/services/personal-feed";

export function createCalendarFeedAdapter(): CalendarFeedPort {
  return {
    loadByToken(token) {
      return loadPersonalCalendarFeed(token);
    },
  };
}
