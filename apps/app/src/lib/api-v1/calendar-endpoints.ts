import type {
  CalendarItem,
  CalendarPreferences,
  CalendarViewMode,
} from "@/lib/calendar";
import { apiV1Request, type ApiV1RequestOptions } from "./client";

export type V1CalendarBundle = {
  items: CalendarItem[];
  preferences: CalendarPreferences;
  canViewTeamAvailability: boolean;
};

export type V1CalendarRangeParams = {
  from?: string;
  to?: string;
  view?: CalendarViewMode;
};

function withQuery(path: string, params: Record<string, unknown>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    query.set(key, String(value));
  }
  const suffix = query.toString();
  return suffix ? `${path}?${suffix}` : path;
}

export function getCalendarBundleV1(
  params: V1CalendarRangeParams = {},
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1CalendarBundle>(
    withQuery("/calendar", {
      from: params.from,
      to: params.to,
      view: params.view,
    }),
    { ...options, method: "GET" },
  );
}
