import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { QueryClient } from "@tanstack/react-query";

import {
  CALENDAR_EVENT_PREVIEW_STALE_TIME,
  getCalendarEventPreviewQueryKey,
  getCalendarPreviewEventId,
  previewOptions,
  createPreviewPrefetcher,
} from "../calendar-event-preview-query";
import type { CalendarItem } from "@/lib/calendar";

describe("Calendar event preview React Query helpers & loading.tsx", () => {
  it("deduplicates a preview and isolates the same event across sessions", async () => {
    const client = new QueryClient();
    const requests: string[] = [];
    const previous = globalThis.fetch;
    globalThis.fetch = (async (url: string) => {
      requests.push(url);
      return Response.json({ data: { eventId: "evt-1" } });
    }) as typeof fetch;
    try {
      const first = previewOptions("church:user:session1", "evt-1");
      await Promise.all([client.prefetchQuery(first), client.fetchQuery(first)]);
      await client.fetchQuery(first);
      expect(requests).toEqual(["/api/v1/events/evt-1/preview"]);
      for (const scope of ["church:user:session2", "church:other:session1", "other:user:session1"]) {
        const next = previewOptions(scope, "evt-1");
        expect(client.getQueryData(next.queryKey)).toBeUndefined();
        await client.fetchQuery(next);
      }
      expect(requests).toHaveLength(4);
    } finally {
      globalThis.fetch = previous;
      client.clear();
    }
  });

  it("cancels abandoned hover and touch intents before fetching", async () => {
    const client = new QueryClient();
    const prefetcher = createPreviewPrefetcher(client, "org:user:session");
    prefetcher.schedule({ type: "event", metadata: { eventId: "evt" } } as CalendarItem);
    prefetcher.schedule(null);
    await Bun.sleep(170);
    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });

  it("gera queryKey estável e extrai eventId apenas de eventos e escalas", () => {
    expect(getCalendarEventPreviewQueryKey("scope-1", "evt-1")).toEqual([
      "calendar",
      "event-preview",
      "scope-1",
      "evt-1",
    ]);
    expect(CALENDAR_EVENT_PREVIEW_STALE_TIME).toBe(2 * 60 * 1000);

    const eventItem = {
      id: "1",
      type: "event",
      title: "Culto",
      startsAt: "2026-11-29T12:00:00.000Z",
      endsAt: "2026-11-29T14:00:00.000Z",
      allDay: false,
      metadata: { eventId: "evt-1" },
    } as CalendarItem;

    const birthdayItem = {
      id: "2",
      type: "birthday",
      title: "Aniversário",
      startsAt: "2026-11-29T00:00:00.000Z",
      endsAt: "2026-11-29T23:59:59.000Z",
      allDay: true,
    } as CalendarItem;

    expect(getCalendarPreviewEventId(eventItem)).toBe("evt-1");
    expect(getCalendarPreviewEventId(birthdayItem)).toBeNull();
    expect(getCalendarPreviewEventId(null)).toBeNull();
  });

  it("garante que calendar/loading.tsx não usa data-calendar-active nem data-calendar-container", () => {
    const loadingPath = join(
      import.meta.dir,
      "..",
      "..",
      "..",
      "app",
      "(app)",
      "calendar",
      "loading.tsx",
    );
    const source = readFileSync(loadingPath, "utf8");
    expect(source).not.toContain("data-calendar-active");
    expect(source).not.toContain("data-calendar-container");
  });
});
