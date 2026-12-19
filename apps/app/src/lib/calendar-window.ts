import { fromZonedTime } from "date-fns-tz";

import {
  calendarDateKey,
  getCalendarRange,
  type CalendarFilterType,
  type CalendarItem,
  type CalendarViewMode,
} from "@/lib/calendar";

export const CALENDAR_QUERY_KEY_PREFIX = ["calendar", "window"] as const;

export function getCalendarWindowQueryKeyPrefix(previewScope: string) {
  return [...CALENDAR_QUERY_KEY_PREFIX, previewScope] as const;
}

export function getCalendarWindowQueryKey(
  previewScope: string,
  windowKey: string,
) {
  return [...CALENDAR_QUERY_KEY_PREFIX, previewScope, windowKey] as const;
}

const VALID_VIEWS = new Set<CalendarViewMode>([
  "month",
  "week",
  "day",
  "year",
  "agenda",
]);

const VALID_FILTER_TYPES = new Set<CalendarFilterType>([
  "all",
  "events",
  "assignments",
  "unavailabilities",
  "birthdays",
]);

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export type CalendarFetchWindow = {
  key: string;
  startKey: string;
  endKey: string;
  from: string;
  to: string;
  viewMode: CalendarViewMode;
};

export type ParsedCalendarSearchParams = {
  view: CalendarViewMode | null;
  dateKey: string | null;
  type: CalendarFilterType;
  departmentId: string;
};

function firstParam(
  value: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export function isValidDateKey(value: string | undefined | null): value is string {
  if (!value) return false;
  const match = DATE_KEY_PATTERN.exec(value.trim());
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (
    !Number.isInteger(year) ||
    year < 1900 ||
    year > 2200 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }

  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

export function safeCalendarTimeZone(timeZone?: string | null): string {
  const candidate = timeZone?.trim() || "America/Sao_Paulo";
  try {
    Intl.DateTimeFormat("en-CA", { timeZone: candidate }).format(new Date(0));
    return candidate;
  } catch {
    return "America/Sao_Paulo";
  }
}

export function getCalendarDateFromKey(
  dateKey: string,
  timeZone?: string | null,
): Date {
  const tz = safeCalendarTimeZone(timeZone);
  return fromZonedTime(`${dateKey}T12:00:00`, tz);
}

function toLocalAnchorDate(date: Date, timeZone: string): Date {
  const key = calendarDateKey(date, timeZone);
  return new Date(`${key}T12:00:00`);
}

function buildWindowFromKeys(
  startKey: string,
  endKey: string,
  weekStartsOn: 0 | 1,
  timeZone: string,
  viewMode: CalendarViewMode,
): CalendarFetchWindow {
  const tz = safeCalendarTimeZone(timeZone);
  return {
    key: `${startKey}:${endKey}:${weekStartsOn}:${tz}`,
    startKey,
    endKey,
    from: fromZonedTime(`${startKey}T00:00:00.000`, tz).toISOString(),
    to: fromZonedTime(`${endKey}T23:59:59.999`, tz).toISOString(),
    viewMode,
  };
}

/**
 * Computes the API date window for a given view and anchor date in the church
 * timezone. Month, week, and day views share the surrounding month grid (union
 * with the visible week) so switching between them inside the same month hits
 * the same cache entry with zero extra requests.
 */
export function getCalendarFetchWindow(
  viewMode: CalendarViewMode,
  anchorDate: Date,
  weekStartsOn: 0 | 1,
  timeZone?: string | null,
): CalendarFetchWindow {
  const tz = safeCalendarTimeZone(timeZone);
  const localAnchor = toLocalAnchorDate(anchorDate, tz);

  if (viewMode === "year" || viewMode === "agenda") {
    const range = getCalendarRange(viewMode, localAnchor, weekStartsOn);
    return buildWindowFromKeys(
      range.startKey,
      range.endKey,
      weekStartsOn,
      tz,
      viewMode,
    );
  }

  const monthRange = getCalendarRange("month", localAnchor, weekStartsOn);
  const viewRange = getCalendarRange(viewMode, localAnchor, weekStartsOn);
  const startKey =
    viewRange.startKey < monthRange.startKey
      ? viewRange.startKey
      : monthRange.startKey;
  const endKey =
    viewRange.endKey > monthRange.endKey
      ? viewRange.endKey
      : monthRange.endKey;

  return buildWindowFromKeys(startKey, endKey, weekStartsOn, tz, viewMode);
}

/**
 * Lightweight current-context window covering the current real week (for the
 * "Sua semana: N escalas" badge) and the upcoming 30 days (for "A seguir").
 */
export function getCalendarUpcomingWindow(
  now: Date,
  weekStartsOn: 0 | 1,
  timeZone?: string | null,
): CalendarFetchWindow {
  const tz = safeCalendarTimeZone(timeZone);
  const localAnchor = toLocalAnchorDate(now, tz);
  const weekRange = getCalendarRange("week", localAnchor, weekStartsOn);
  const agendaRange = getCalendarRange("agenda", localAnchor, weekStartsOn);
  const startKey =
    weekRange.startKey < agendaRange.startKey
      ? weekRange.startKey
      : agendaRange.startKey;
  const endKey =
    weekRange.endKey > agendaRange.endKey
      ? weekRange.endKey
      : agendaRange.endKey;

  return buildWindowFromKeys(startKey, endKey, weekStartsOn, tz, "agenda");
}

export function doesWindowCover(
  outer: Pick<CalendarFetchWindow, "startKey" | "endKey">,
  inner: Pick<CalendarFetchWindow, "startKey" | "endKey">,
): boolean {
  return outer.startKey <= inner.startKey && outer.endKey >= inner.endKey;
}

export function parseCalendarSearchParams(
  params: Record<string, string | string[] | undefined>,
  options?: { allowedDepartmentIds?: Iterable<string> },
): ParsedCalendarSearchParams {
  const rawView = firstParam(params.view)?.trim().toLowerCase();
  const view =
    rawView && VALID_VIEWS.has(rawView as CalendarViewMode)
      ? (rawView as CalendarViewMode)
      : null;

  const rawDate = firstParam(params.date)?.trim();
  const dateKey = isValidDateKey(rawDate) ? rawDate : null;

  const rawType = firstParam(params.type)?.trim().toLowerCase();
  const type =
    rawType && VALID_FILTER_TYPES.has(rawType as CalendarFilterType)
      ? (rawType as CalendarFilterType)
      : "all";

  const rawDepartment = firstParam(params.department)?.trim();
  let departmentId = "all";
  if (rawDepartment && rawDepartment !== "all") {
    if (options?.allowedDepartmentIds) {
      const allowed = new Set(options.allowedDepartmentIds);
      departmentId = allowed.has(rawDepartment) ? rawDepartment : "all";
    } else {
      departmentId = rawDepartment;
    }
  }

  return { view, dateKey, type, departmentId };
}

export function buildCalendarSearchString(
  state: {
    view: CalendarViewMode | null;
    dateKey: string | null;
    type: CalendarFilterType;
    departmentId: string;
  },
  options?: { todayKey?: string },
): string {
  const params = new URLSearchParams();

  if (state.view) {
    params.set("view", state.view);
  }
  if (state.dateKey && state.dateKey !== options?.todayKey) {
    params.set("date", state.dateKey);
  }
  if (state.type !== "all") {
    params.set("type", state.type);
  }
  if (state.departmentId && state.departmentId !== "all") {
    params.set("department", state.departmentId);
  }

  const query = params.toString();
  return query ? `?${query}` : "";
}

export function mergeCalendarItems(
  ...lists: Array<readonly CalendarItem[] | undefined>
): CalendarItem[] {
  const byId = new Map<string, CalendarItem>();
  for (const list of lists) {
    if (!list) continue;
    for (const item of list) {
      if (!byId.has(item.id)) {
        byId.set(item.id, item);
      }
    }
  }
  return Array.from(byId.values());
}
