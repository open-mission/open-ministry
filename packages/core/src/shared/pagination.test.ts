import { describe, expect, it } from "bun:test";
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, paginate, parsePagination } from "./pagination";
import { DomainError } from "./errors";

describe("parsePagination", () => {
  it("applies defaults for absent values", () => {
    expect(parsePagination()).toEqual({ page: 1, limit: DEFAULT_PAGE_SIZE });
  });

  it("parses numeric strings from query parameters", () => {
    expect(parsePagination({ page: "3", limit: "25" })).toEqual({ page: 3, limit: 25 });
  });

  it("rejects non-integers and values below the minimum", () => {
    expect(() => parsePagination({ page: 0 })).toThrow(DomainError);
    expect(() => parsePagination({ limit: "abc" })).toThrow(DomainError);
    expect(() => parsePagination({ limit: 1.5 })).toThrow(DomainError);
  });

  it("clamps the maximum page size", () => {
    expect(() => parsePagination({ limit: MAX_PAGE_SIZE + 1 })).toThrow("Invalid limit.");
    expect(parsePagination({ limit: MAX_PAGE_SIZE }).limit).toBe(MAX_PAGE_SIZE);
  });
});

describe("paginate", () => {
  const items = ["a", "b", "c", "d", "e"];

  it("returns the requested slice and accurate metadata", () => {
    const page = paginate(items, { page: 2, limit: 2 });
    expect(page.items).toEqual(["c", "d"]);
    expect(page.meta).toEqual({ page: 2, limit: 2, total: 5, totalPages: 3, hasNext: true });
  });

  it("reports an empty collection with one page", () => {
    const page = paginate([], { page: 1, limit: 20 });
    expect(page.items).toEqual([]);
    expect(page.meta.totalPages).toBe(1);
    expect(page.meta.hasNext).toBe(false);
  });
});
