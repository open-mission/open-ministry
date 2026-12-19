"use client";

import { refreshEventTeams } from "./event-team-query";
import { getQueryClient } from "@/components/providers/query-provider";

export function invalidateEventPreview(eventId: string) {
  // Discard stale previews even when the calendar dialog is closed.
  void getQueryClient().resetQueries({
    queryKey: ["calendar", "event-preview"],
    predicate: (query) => query.queryKey[3] === eventId,
  });
}

export function invalidateSchedule(eventId: string) {
  invalidateEventPreview(eventId);
  void refreshEventTeams(getQueryClient(), eventId);
}
