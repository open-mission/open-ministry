import { validationError } from "./errors";

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface PageRequest {
  readonly page: number;
  readonly limit: number;
}

export interface PageMeta {
  readonly page: number;
  readonly limit: number;
  readonly total: number;
  readonly totalPages: number;
  readonly hasNext: boolean;
}

export interface Page<T> {
  readonly items: readonly T[];
  readonly meta: PageMeta;
}

/** Accepts untrusted query-string values and returns a clamped, validated page request. */
export function parsePagination(input: { page?: unknown; limit?: unknown } = {}): PageRequest {
  const page = normalizeInteger(input.page, 1, 1, Number.MAX_SAFE_INTEGER, "page");
  const limit = normalizeInteger(input.limit, DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE, "limit");
  return { page, limit };
}

function normalizeInteger(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  field: string,
): number {
  if (value === undefined || value === null || value === "") return fallback;
  const numeric = typeof value === "string" ? Number(value) : value;
  if (typeof numeric !== "number" || !Number.isInteger(numeric) || numeric < min || numeric > max) {
    throw validationError(`Invalid ${field}.`, { field, min, max, received: value });
  }
  return numeric;
}

export function paginate<T>(items: readonly T[], request: PageRequest): Page<T> {
  const total = items.length;
  const start = (request.page - 1) * request.limit;
  const totalPages = Math.max(1, Math.ceil(total / request.limit));
  return {
    items: items.slice(start, start + request.limit),
    meta: {
      page: request.page,
      limit: request.limit,
      total,
      totalPages,
      hasNext: request.page < totalPages,
    },
  };
}
