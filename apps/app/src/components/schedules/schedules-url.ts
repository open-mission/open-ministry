import {
  parseCoverageFilter,
  type CoverageFilter,
} from "@/lib/events-pure";

export type SchedulesFilters = {
  coverage: CoverageFilter;
  departmentId?: string;
  query: string;
};

export const DEFAULT_SCHEDULES_COVERAGE: CoverageFilter = "attention";

export function parseSchedulesFilters(searchParams: {
  get(name: string): string | null;
}): SchedulesFilters {
  const coverage =
    parseCoverageFilter(searchParams.get("coverage") ?? undefined) ??
    DEFAULT_SCHEDULES_COVERAGE;
  const departmentId = searchParams.get("department") || undefined;
  const query = searchParams.get("q") ?? "";

  return { coverage, departmentId, query };
}

export function buildSchedulesHref(
  pathname: string,
  currentSearch: string,
  patch: Record<string, string | undefined>,
): string {
  const params = new URLSearchParams(currentSearch);

  for (const [key, value] of Object.entries(patch)) {
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
  }

  const queryString = params.toString();
  return queryString ? `${pathname}?${queryString}` : pathname;
}
