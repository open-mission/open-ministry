import { describe, expect, it, mock } from "bun:test";
import { QueryClient } from "@tanstack/react-query";

mock.module("server-only", () => ({}));

const {
  buildCalendarSearchString,
  doesWindowCover,
  getCalendarDateFromKey,
  getCalendarFetchWindow,
  getCalendarUpcomingWindow,
  getCalendarWindowQueryKey,
  getCalendarWindowQueryKeyPrefix,
  isValidDateKey,
  mergeCalendarItems,
  parseCalendarSearchParams,
} = await import("@/lib/calendar-window");

const {
  resolveBirthdayDateKey,
  resolveBirthdayYears,
  resolveCalendarWindowBounds,
  resolveUnavailabilityPrefetchBounds,
  shiftDateKey,
} = await import("@/features/events/services/calendar-data");

describe("calendar-window helpers", () => {
  it("normalizes anchor dates in the church timezone so month/week/day share cache keys", () => {
    // 2026-12-01T01:30:00Z is still 2026-11-30 22:30 in America/Sao_Paulo.
    const lateEveningSp = new Date("2026-12-01T01:30:00.000Z");

    const monthWindow = getCalendarFetchWindow(
      "month",
      lateEveningSp,
      0,
      "America/Sao_Paulo",
    );
    const dayWindow = getCalendarFetchWindow(
      "day",
      lateEveningSp,
      0,
      "America/Sao_Paulo",
    );
    const weekWindow = getCalendarFetchWindow(
      "week",
      lateEveningSp,
      0,
      "America/Sao_Paulo",
    );

    expect(monthWindow.startKey).toBe("2026-11-01");
    expect(monthWindow.endKey).toBe("2026-12-05");
    expect(dayWindow.key).toBe(monthWindow.key);
    expect(weekWindow.key).toBe(monthWindow.key);
    expect(monthWindow.from).toBe("2026-11-01T03:00:00.000Z");
    expect(monthWindow.to).toBe("2026-12-06T02:59:59.999Z");
  });

  it("unions month and week ranges when a week spans across months", () => {
    const decMid = getCalendarDateFromKey("2026-12-30", "America/Sao_Paulo");
    const weekWindow = getCalendarFetchWindow(
      "week",
      decMid,
      0,
      "America/Sao_Paulo",
    );
    expect(weekWindow.startKey).toBe("2026-11-29");
    expect(weekWindow.endKey).toBe("2027-01-02");
  });

  it("computes year, agenda, and upcoming coverage windows", () => {
    const now = getCalendarDateFromKey("2026-06-28", "America/Sao_Paulo");
    const yearWindow = getCalendarFetchWindow("year", now, 0, "America/Sao_Paulo");
    const agendaWindow = getCalendarFetchWindow(
      "agenda",
      now,
      0,
      "America/Sao_Paulo",
    );
    const upcomingWindow = getCalendarUpcomingWindow(now, 0, "America/Sao_Paulo");
    const monthWindow = getCalendarFetchWindow("month", now, 0, "America/Sao_Paulo");

    expect(yearWindow.startKey).toBe("2026-01-01");
    expect(yearWindow.endKey).toBe("2026-12-31");
    expect(agendaWindow.startKey).toBe("2026-06-28");
    expect(agendaWindow.endKey).toBe("2026-07-27");
    expect(doesWindowCover(yearWindow, upcomingWindow)).toBe(true);
    expect(doesWindowCover(monthWindow, upcomingWindow)).toBe(false);
  });

  it("validates and serializes deep-link search params safely", () => {
    expect(isValidDateKey("2026-02-28")).toBe(true);
    expect(isValidDateKey("2026-02-29")).toBe(false);
    expect(isValidDateKey("2024-02-29")).toBe(true);
    expect(isValidDateKey("2026-13-01")).toBe(false);

    const parsed = parseCalendarSearchParams(
      {
        view: "week",
        date: "2027-04-12",
        type: "assignments",
        department: "dept-louvor",
      },
      { allowedDepartmentIds: ["dept-louvor", "dept-midia"] },
    );
    expect(parsed).toEqual({
      view: "week",
      dateKey: "2027-04-12",
      type: "assignments",
      departmentId: "dept-louvor",
    });

    const sanitized = parseCalendarSearchParams(
      {
        view: "invalid",
        date: "2026-02-30",
        type: "bogus",
        department: "dept-secret",
      },
      { allowedDepartmentIds: ["dept-louvor"] },
    );
    expect(sanitized).toEqual({
      view: null,
      dateKey: null,
      type: "all",
      departmentId: "all",
    });

    expect(
      buildCalendarSearchString(
        {
          view: "week",
          dateKey: "2026-12-19",
          type: "all",
          departmentId: "all",
        },
        { todayKey: "2026-12-19" },
      ),
    ).toBe("?view=week");

    expect(
      buildCalendarSearchString(
        {
          view: "year",
          dateKey: "2028-05-10",
          type: "birthdays",
          departmentId: "dept-louvor",
        },
        { todayKey: "2026-12-19" },
      ),
    ).toBe("?view=year&date=2028-05-10&type=birthdays&department=dept-louvor");
  });

  it("scopes calendar window query keys and invalidations by previewScope", async () => {
    const scopeA = JSON.stringify(["org-1", "user-1", "session-1"]);
    const scopeB = JSON.stringify(["org-1", "user-1", "session-2"]);
    const scopeC = JSON.stringify(["org-2", "user-1", "session-1"]);
    const windowKey = "2026-11-01:2026-12-05:0:America/Sao_Paulo";

    const keyA = getCalendarWindowQueryKey(scopeA, windowKey);
    const keyB = getCalendarWindowQueryKey(scopeB, windowKey);
    const keyC = getCalendarWindowQueryKey(scopeC, windowKey);

    expect(keyA).toEqual(["calendar", "window", scopeA, windowKey]);
    expect(keyA).not.toEqual(keyB);
    expect(keyA).not.toEqual(keyC);

    const queryClient = new QueryClient();
    queryClient.setQueryData(keyA, [{ id: "a" }]);
    queryClient.setQueryData(keyB, [{ id: "b" }]);
    queryClient.setQueryData(keyC, [{ id: "c" }]);

    await queryClient.invalidateQueries({
      queryKey: getCalendarWindowQueryKeyPrefix(scopeA),
      refetchType: "none",
    });

    expect(queryClient.getQueryState(keyA)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(keyB)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(keyC)?.isInvalidated).toBe(false);
  });

  it("deduplicates merged calendar items by id", () => {
    const a = {
      id: "event-1",
      type: "event" as const,
      title: "Culto",
      startsAt: "2026-11-01T21:00:00.000Z",
      endsAt: "2026-11-01T23:00:00.000Z",
      allDay: false,
      color: "primary" as const,
    };
    const b = { ...a, id: "event-2", title: "Ensaio" };
    expect(mergeCalendarItems([a], [a, b]).map((item) => item.id)).toEqual([
      "event-1",
      "event-2",
    ]);
  });
});

describe("calendar-data range and birthday helpers", () => {
  it("computes only relevant birthday years and preserves legacy fallback without range", () => {
    expect(resolveBirthdayYears(null, null, 2026)).toEqual([2025, 2026, 2027]);
    expect(resolveBirthdayYears("2026-06-01", "2026-06-30", 2026)).toEqual([2026]);
    expect(resolveBirthdayYears("2026-11-29", "2027-01-02", 2026)).toEqual([
      2026,
      2027,
    ]);
    expect(resolveBirthdayYears("2030-03-01", "2030-03-31", 2026)).toEqual([2030]);
    expect(resolveBirthdayYears("2026-07-01", "2026-06-01", 2026)).toEqual([]);
    // Pathological span is capped to prevent unbounded generation.
    expect(resolveBirthdayYears("1950-01-01", "2099-12-31", 2026)).toHaveLength(11);
  });

  it("clamps Feb 29 birthdays in non-leap years and keeps Feb 29 in leap years", () => {
    expect(resolveBirthdayDateKey(2026, 2, 29)).toBe("2026-02-28");
    expect(resolveBirthdayDateKey(2028, 2, 29)).toBe("2028-02-29");
    expect(shiftDateKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDateKey("2026-01-01", -1)).toBe("2025-12-31");
  });

  it("parses date-only end bounds as inclusive end of UTC day", () => {
    const bounds = resolveCalendarWindowBounds({
      from: "2026-06-01",
      to: "2026-06-30",
    });
    expect(bounds.hasRange).toBe(true);
    expect(bounds.fromDate?.toISOString()).toBe("2026-06-01T00:00:00.000Z");
    expect(bounds.toDate?.toISOString()).toBe("2026-06-30T23:59:59.999Z");

    const empty = resolveCalendarWindowBounds(undefined);
    expect(empty.hasRange).toBe(false);
    expect(empty.fromDate).toBeUndefined();
    expect(empty.toDate).toBeUndefined();
  });

  it("pads unavailability prefetch bounds by ±2 UTC days to cover all timezones safely", () => {
    const bounds = resolveCalendarWindowBounds({
      from: "2026-01-01T00:00:00.000Z",
      to: "2026-12-31T23:59:59.999Z",
    });
    expect(resolveUnavailabilityPrefetchBounds(bounds)).toEqual({
      fromDateKey: "2025-12-30",
      toDateKey: "2027-01-02",
    });

    const openStart = resolveCalendarWindowBounds({
      to: "2026-03-01",
    });
    expect(resolveUnavailabilityPrefetchBounds(openStart)).toEqual({
      fromDateKey: null,
      toDateKey: "2026-03-03",
    });

    const empty = resolveCalendarWindowBounds(undefined);
    expect(resolveUnavailabilityPrefetchBounds(empty)).toEqual({
      fromDateKey: null,
      toDateKey: null,
    });
  });
});

const {
  calendarWindowQueryOptions,
  canPrefetchCalendarWindow,
  createCalendarWindowPrefetcher,
} = await import("../use-calendar-window");

describe("calendar-window intent prefetch", () => {
  it("warms the exact TanStack query cache entry, deduplicates, and isolates by scope", async () => {
    const queryClient = new QueryClient();
    const requests: string[] = [];
    const previousFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      requests.push(url);
      return Response.json({ data: { items: [{ id: "evt-next" }] } });
    }) as typeof fetch;

    try {
      const scopeA = JSON.stringify(["org-1", "user-1", "session-1"]);
      const scopeB = JSON.stringify(["org-2", "user-1", "session-1"]);
      const activeMonth = getCalendarFetchWindow(
        "month",
        getCalendarDateFromKey("2026-11-15", "America/Sao_Paulo"),
        0,
        "America/Sao_Paulo",
      );
      const nextMonth = getCalendarFetchWindow(
        "month",
        getCalendarDateFromKey("2026-12-15", "America/Sao_Paulo"),
        0,
        "America/Sao_Paulo",
      );

      const prefetcher = createCalendarWindowPrefetcher(queryClient, scopeA, {
        delayMs: 10,
      });
      prefetcher.schedule(nextMonth, [activeMonth]);
      await Bun.sleep(40);

      expect(requests).toHaveLength(1);
      const cached = queryClient.getQueryData(
        calendarWindowQueryOptions(scopeA, nextMonth).queryKey,
      );
      expect(cached as unknown).toEqual([{ id: "evt-next" }]);

      // Subsequent fetch with exact options reuses warm cache without duplicate request.
      const fetched = await queryClient.fetchQuery(
        calendarWindowQueryOptions(scopeA, nextMonth),
      );
      expect(fetched as unknown).toEqual([{ id: "evt-next" }]);
      expect(requests).toHaveLength(1);

      // Different tenant/user/session scope is isolated.
      expect(
        queryClient.getQueryData(
          calendarWindowQueryOptions(scopeB, nextMonth).queryKey,
        ),
      ).toBeUndefined();

      // Scope prefix invalidation invalidates the prefetched window in scopeA only.
      await queryClient.invalidateQueries({
        queryKey: getCalendarWindowQueryKeyPrefix(scopeA),
        refetchType: "none",
      });
      expect(
        queryClient.getQueryState(
          calendarWindowQueryOptions(scopeA, nextMonth).queryKey,
        )?.isInvalidated,
      ).toBe(true);
    } finally {
      globalThis.fetch = previousFetch;
      queryClient.clear();
    }
  });

  it("cancels pending prefetch timers on abandon and skips covered/redundant windows", async () => {
    const queryClient = new QueryClient();
    const requests: string[] = [];
    const previousFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      requests.push(url);
      return Response.json({ data: { items: [] } });
    }) as typeof fetch;

    try {
      const scope = JSON.stringify(["org-1", "user-1", "session-1"]);
      const activeDay = getCalendarFetchWindow(
        "day",
        getCalendarDateFromKey("2026-11-15", "America/Sao_Paulo"),
        0,
        "America/Sao_Paulo",
      );
      const nextDaySameMonth = getCalendarFetchWindow(
        "day",
        getCalendarDateFromKey("2026-11-16", "America/Sao_Paulo"),
        0,
        "America/Sao_Paulo",
      );
      const nextMonth = getCalendarFetchWindow(
        "month",
        getCalendarDateFromKey("2026-12-15", "America/Sao_Paulo"),
        0,
        "America/Sao_Paulo",
      );

      const prefetcher = createCalendarWindowPrefetcher(queryClient, scope, {
        delayMs: 25,
      });

      // Redundant/covered window (same month fetch window) is skipped immediately.
      prefetcher.schedule(nextDaySameMonth, [activeDay]);
      await Bun.sleep(50);
      expect(requests).toHaveLength(0);

      // Abandoned hover/focus cancels pending timer before it fires.
      prefetcher.schedule(nextMonth, [activeDay]);
      prefetcher.cancel();
      await Bun.sleep(50);
      expect(requests).toHaveLength(0);
    } finally {
      globalThis.fetch = previousFetch;
      queryClient.clear();
    }
  });

  it("guards against hidden document, offline, saveData, and slow connections", () => {
    const originalDocument = Object.getOwnPropertyDescriptor(
      globalThis,
      "document",
    );
    const originalNavigator = Object.getOwnPropertyDescriptor(
      globalThis,
      "navigator",
    );

    const setEnv = (
      hidden: boolean,
      onLine: boolean,
      connection?: { saveData?: boolean; effectiveType?: string },
    ) => {
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: { hidden },
      });
      Object.defineProperty(globalThis, "navigator", {
        configurable: true,
        value: { onLine, connection },
      });
    };

    try {
      setEnv(false, true, { saveData: false, effectiveType: "4g" });
      expect(canPrefetchCalendarWindow()).toBe(true);

      setEnv(true, true, { saveData: false, effectiveType: "4g" });
      expect(canPrefetchCalendarWindow()).toBe(false);

      setEnv(false, false, { saveData: false, effectiveType: "4g" });
      expect(canPrefetchCalendarWindow()).toBe(false);

      setEnv(false, true, { saveData: true, effectiveType: "4g" });
      expect(canPrefetchCalendarWindow()).toBe(false);

      setEnv(false, true, { saveData: false, effectiveType: "2g" });
      expect(canPrefetchCalendarWindow()).toBe(false);

      setEnv(false, true, { saveData: false, effectiveType: "slow-2g" });
      expect(canPrefetchCalendarWindow()).toBe(false);
    } finally {
      if (originalDocument) {
        Object.defineProperty(globalThis, "document", originalDocument);
      } else {
        delete (globalThis as { document?: unknown }).document;
      }
      if (originalNavigator) {
        Object.defineProperty(globalThis, "navigator", originalNavigator);
      } else {
        delete (globalThis as { navigator?: unknown }).navigator;
      }
    }
  });
});
