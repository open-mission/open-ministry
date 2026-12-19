"use client";

import { queryOptions, type QueryClient } from "@tanstack/react-query";

import { apiV1Request } from "@/lib/api-v1/client";
import type { CalendarEventPreview, CalendarItem } from "@/lib/calendar";

export const CALENDAR_EVENT_PREVIEW_STALE_TIME = 2 * 60 * 1000;

export function getCalendarEventPreviewQueryKey(scope: string, eventId: string) {
  return ["calendar", "event-preview", scope, eventId] as const;
}

export function previewOptions(scope: string, eventId: string) {
  return queryOptions({
    queryKey: getCalendarEventPreviewQueryKey(scope, eventId),
    queryFn: async ({ signal }) => {
      const response = await apiV1Request<CalendarEventPreview | null>(
        `/events/${encodeURIComponent(eventId)}/preview`,
        { signal, cache: "no-store" },
      );
      return response.data;
    },
    staleTime: CALENDAR_EVENT_PREVIEW_STALE_TIME,
    gcTime: 5 * 60 * 1000,
    retry: false,
  });
}

export function getCalendarPreviewEventId(
  item: CalendarItem | null | undefined,
): string | null {
  if (!item || (item.type !== "event" && item.type !== "assignment")) {
    return null;
  }
  return item.metadata?.eventId ?? null;
}

export function createPreviewPrefetcher(client: QueryClient, scope: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  function cancel() {
    clearTimeout(timer);
  }
  function schedule(item: CalendarItem | null) {
    cancel();
    const eventId = getCalendarPreviewEventId(item);
    if (!eventId || !scope) return;
    timer = setTimeout(() => {
      const connection = (navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }).connection;
      if (
        document.hidden || !navigator.onLine || connection?.saveData ||
        connection?.effectiveType?.includes("2g") ||
        client.isFetching({ queryKey: ["calendar", "event-preview"] }) >= 2
      ) return;
      void client.prefetchQuery(previewOptions(scope, eventId));
    }, 140);
  }
  return { schedule, cancel };
}
