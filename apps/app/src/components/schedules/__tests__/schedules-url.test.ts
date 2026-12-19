import { describe, expect, it } from "bun:test";

import {
  DEFAULT_SCHEDULES_COVERAGE,
  buildSchedulesHref,
  parseSchedulesFilters,
} from "@/components/schedules/schedules-url";

describe("schedules-url", () => {
  it("defaults to attention coverage and reads department and query from the URL", () => {
    expect(DEFAULT_SCHEDULES_COVERAGE).toBe("attention");
    expect(parseSchedulesFilters(new URLSearchParams(""))).toEqual({
      coverage: "attention",
      departmentId: undefined,
      query: "",
    });
    expect(
      parseSchedulesFilters(
        new URLSearchParams("coverage=complete&department=dept-1&q=culto"),
      ),
    ).toEqual({
      coverage: "complete",
      departmentId: "dept-1",
      query: "culto",
    });
    expect(
      parseSchedulesFilters(
        new URLSearchParams("coverage=desconhecida&department=&q="),
      ),
    ).toEqual({
      coverage: "attention",
      departmentId: undefined,
      query: "",
    });
  });

  it("patches filters while preserving unrelated or untouched params", () => {
    expect(
      buildSchedulesHref("/schedules", "", { coverage: "all" }),
    ).toBe("/schedules?coverage=all");
    expect(
      buildSchedulesHref(
        "/schedules",
        "?coverage=attention&department=dept-1&q=culto",
        { q: "noite", department: undefined },
      ),
    ).toBe("/schedules?coverage=attention&q=noite");
    expect(
      buildSchedulesHref("/schedules", "?coverage=all&q=culto", { q: "" }),
    ).toBe("/schedules?coverage=all");
    expect(
      buildSchedulesHref("/schedules", "?coverage=all", {
        coverage: undefined,
        q: undefined,
      }),
    ).toBe("/schedules");
  });
});
