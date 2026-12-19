import { beforeEach, describe, expect, it, mock } from "bun:test";

mock.module("server-only", () => ({}));

const state = {
  joins: [] as unknown[][],
  conditions: null as unknown,
  ordering: null as unknown,
  limit: null as number | null,
  rows: [] as Array<Record<string, unknown>>,
  reset() {
    this.joins = [];
    this.conditions = null;
    this.ordering = null;
    this.limit = null;
    this.rows = [];
  },
};

const columns = {
  personId: "assignment.personId",
  assignmentId: "assignment.id",
  scheduleId: "assignment.scheduleId",
  departmentId: "assignment.departmentId",
  functionId: "assignment.functionId",
  schedule_id: "schedule.id",
  event_id: "event.id",
  organizationId: "event.organizationId",
  endsAt: "event.endsAt",
  startsAt: "event.startsAt",
  id: "id",
  title: "title",
  location: "location",
  name: "name",
};

mock.module("@/db/schema", () => ({
  scheduleAssignment: {
    id: columns.assignmentId,
    personId: columns.personId,
    scheduleId: columns.scheduleId,
    departmentId: columns.departmentId,
    functionId: columns.functionId,
  },
  schedule: { id: columns.schedule_id },
  event: {
    id: columns.event_id,
    organizationId: columns.organizationId,
    endsAt: columns.endsAt,
    startsAt: columns.startsAt,
    title: columns.title,
    location: columns.location,
  },
  department: { id: "department.id", name: "department.name" },
  departmentFunction: {
    id: "function.id",
    name: "function.name",
  },
}));

mock.module("drizzle-orm", () => ({
  and: (...conditions: unknown[]) => ({ kind: "and", conditions }),
  asc: (column: unknown) => ({ kind: "asc", column }),
  eq: (left: unknown, right: unknown) => ({ kind: "eq", left, right }),
  gte: (left: unknown, right: unknown) => ({ kind: "gte", left, right }),
}));

mock.module("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        innerJoin: (...args: unknown[]) => {
          state.joins.push(args);
          return builder;
        },
        where: (conditions: unknown) => {
          state.conditions = conditions;
          return builder;
        },
      }),
    }),
  },
}));

const builder = {
  innerJoin: (...args: unknown[]) => {
    state.joins.push(args);
    return builder;
  },
  where: (conditions: unknown) => {
    state.conditions = conditions;
    return builder;
  },
  orderBy: (ordering: unknown) => {
    state.ordering = ordering;
    return builder;
  },
  limit: (limit: number) => {
    state.limit = limit;
    return Promise.resolve(state.rows);
  },
};

const { getHomeUpcomingAssignments } = await import(
  "@/features/home/services/home-upcoming-assignments"
);

describe("getHomeUpcomingAssignments", () => {
  beforeEach(() => state.reset());

  it("filters by person, organization, and event end, then orders and limits in SQL", async () => {
    state.rows = [
      {
        assignmentId: "assignment-1",
        eventId: "event-1",
        eventTitle: "Sunday service",
        eventStartsAt: new Date("2026-12-20T13:00:00.000Z"),
        eventEndsAt: new Date("2026-12-20T14:00:00.000Z"),
        eventLocation: "Main hall",
        departmentName: "Music",
        functionName: "Vocalist",
      },
    ];

    const assignments = await getHomeUpcomingAssignments(
      "org-1",
      "person-1",
      3,
    );

    expect(state.joins).toHaveLength(4);
    expect(state.conditions).toMatchObject({
      kind: "and",
      conditions: [
        { kind: "eq", left: "assignment.personId", right: "person-1" },
        { kind: "eq", left: "event.organizationId", right: "org-1" },
        { kind: "gte", left: "event.endsAt", right: expect.any(Date) },
      ],
    });
    expect(state.ordering).toEqual({
      kind: "asc",
      column: "event.startsAt",
    });
    expect(state.limit).toBe(3);
    expect(assignments).toEqual([
      {
        id: "assignment-1",
        schedule: {
          event: {
            id: "event-1",
            title: "Sunday service",
            startsAt: new Date("2026-12-20T13:00:00.000Z"),
            endsAt: new Date("2026-12-20T14:00:00.000Z"),
            location: "Main hall",
          },
        },
        department: { name: "Music" },
        function: { name: "Vocalist" },
      },
    ]);
  });

  it("caps the result at the Home maximum and skips the query for an empty limit", async () => {
    await getHomeUpcomingAssignments("org-1", "person-1", 20);
    expect(state.limit).toBe(3);

    state.reset();
    await getHomeUpcomingAssignments("org-1", "person-1", 0);
    expect(state.joins).toHaveLength(0);
    expect(state.limit).toBeNull();
  });
});
