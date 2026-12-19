import { describe, expect, it, mock } from "bun:test";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { readFileSync } from "node:fs";
import { join } from "node:path";

mock.module("server-only", () => ({}));

let mockEventHeaderRow: Record<string, unknown> | null = null;
let mockPlanItemSongRows: Array<{ songId: string | null }> = [];
let mockOwnedEventRows: Array<{ id: string }> = [];
let mockPlanItemRows: Array<Record<string, unknown>> = [];
let mockScheduleRow: { id: string; assignments: Array<Record<string, unknown>> } | null = null;

mock.module("@/db", () => ({
  db: {
    query: {
      event: {
        findFirst: async ({ with: relations, where }: {
          with: Record<string, unknown>;
          where: SQL;
        }) => {
          const { sql, params } = new PgDialect().sqlToQuery(where);
          expect(sql).toContain('"organization_id"');
          expect(params[1]).toBe("org-1");
          if ("departments" in relations) {
            return mockEventHeaderRow && { ...mockEventHeaderRow, planItems: mockPlanItemSongRows };
          }
          if (!mockOwnedEventRows.some((row) => row.id === params[0])) return null;
          return { ...mockOwnedEventRows[0], planItems: mockPlanItemRows, schedule: mockScheduleRow };
        },
      },
    },
  },
}));

const {
  filterEventActingDepartments,
  getEventDetailHeader,
  getEventPlanItems,
  getEventScheduleAssignments,
} = await import("@/lib/events/detail-queries");

describe("dedicated event detail queries", () => {
  it("never caches detail queries with remember()", () => {
    const source = readFileSync(
      join(import.meta.dir, "../../../lib/events/detail-queries.ts"),
      "utf8",
    );
    expect(source).not.toContain("remember(");
  });

  it("getEventDetailHeader returns null when event is not found", async () => {
    mockEventHeaderRow = null;
    mockPlanItemSongRows = [{ songId: "song-1" }];

    const result = await getEventDetailHeader("org-1", "missing");
    expect(result).toBeNull();
  });

  it("getEventDetailHeader computes planItemsCount and hasStageSongs cleanly", async () => {
    mockEventHeaderRow = {
      id: "event-1",
      organizationId: "org-1",
      seriesId: null,
      title: "Culto de Domingo",
      description: null,
      kind: "service",
      location: "Templo",
      startsAt: new Date("2026-12-20T19:00:00Z"),
      endsAt: new Date("2026-12-20T21:00:00Z"),
      recurrence: "none",
      recurrenceInterval: 1,
      recurrenceEndsAt: null,
      departments: [],
      functions: [],
      schedule: { id: "sched-1", assignments: [] },
    };
    mockPlanItemSongRows = [{ songId: null }, { songId: "song-1" }];

    const result = await getEventDetailHeader("org-1", "event-1");
    expect(result).not.toBeNull();
    expect(result?.planItemsCount).toBe(2);
    expect(result?.hasStageSongs).toBe(true);
  });

  it("getEventPlanItems enforces organization ownership and resolves avatarUrl", async () => {
    mockOwnedEventRows = [];
    mockPlanItemRows = [{ id: "item-1" }];
    expect(await getEventPlanItems("org-1", "foreign-event")).toEqual([]);

    mockOwnedEventRows = [{ id: "event-1" }];
    mockPlanItemRows = [
      {
        id: "item-1",
        eventId: "event-1",
        sectionId: null,
        type: "item",
        title: "Louvor",
        description: null,
        durationSeconds: 300,
        order: 0,
        personId: "person-1",
        customResponsible: null,
        songId: "song-1",
        person: {
          id: "person-1",
          name: "Ana",
          image: "/local.png",
          user: { image: "/user.png" },
        },
        song: { id: "song-1", title: "Hosana" },
      },
    ];

    const items = await getEventPlanItems("org-1", "event-1");
    expect(items).toHaveLength(1);
    expect(items[0]?.person?.avatarUrl).toBe("/user.png");
  });

  it("getEventScheduleAssignments enforces organization ownership", async () => {
    mockOwnedEventRows = [];
    mockScheduleRow = {
      id: "sched-1",
      assignments: [{ id: "assign-1" }],
    };
    expect(await getEventScheduleAssignments("org-1", "foreign-event")).toEqual([]);

    mockOwnedEventRows = [{ id: "event-1" }];
    const assignments = await getEventScheduleAssignments("org-1", "event-1");
    expect(assignments).toHaveLength(1);
    expect(assignments[0]?.id).toBe("assign-1");
  });

  it("filterEventActingDepartments keeps only configured functions when specified", () => {
    const departments = [
      {
        id: "dept-music",
        functions: [{ id: "fn-1" }, { id: "fn-2" }, { id: "fn-3" }],
      },
      {
        id: "dept-media",
        functions: [{ id: "fn-4" }, { id: "fn-5" }],
      },
    ];

    const filtered = filterEventActingDepartments(departments, [
      { departmentId: "dept-music", functionId: "fn-2" },
    ]);

    expect(filtered[0]?.functions.map((f) => f.id)).toEqual(["fn-2"]);
    expect(filtered[1]?.functions.map((f) => f.id)).toEqual(["fn-4", "fn-5"]);
  });
});
