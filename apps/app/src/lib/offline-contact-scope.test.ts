import { describe, expect, it, mock } from "bun:test";
import { PgDialect, QueryBuilder } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

const filters: unknown[][] = [];
const builder = new QueryBuilder();
let role = "member";
let leads = false;

async function recordFilter({ where }: { where: SQL }) {
  filters.push(new PgDialect().sqlToQuery(where).params);
  return [];
}

mock.module("server-only", () => ({}));
mock.module("@/db", () => ({
  db: {
    select: builder.select.bind(builder),
    query: {
      member: { findFirst: async () => ({ role }) },
      user: { findFirst: async () => ({ id: "user" }) },
      organization: { findFirst: async () => ({ id: "org" }) },
      person: { findFirst: async () => null, findMany: recordFilter },
      event: { findMany: async () => [] },
      departmentMember: { findMany: recordFilter },
    },
  },
}));
mock.module("@/lib/departments", () => ({
  listUserLeaderDepartments: async () => leads ? [{ id: "led-team" }] : [],
}));
mock.module("@/lib/agenda", () => ({ getUpcomingAssignments: async () => [] }));
mock.module("@/lib/events", () => ({ eventDateParts() {}, formatEventTimeRange() {} }));
mock.module("@/lib/people", () => ({ personDisplayName() {} }));
mock.module("@/lib/plan-utils", () => ({ computePlanItemTimes() {} }));
const { getOfflineBundle } = await import("./offline-service");

describe("offline contact scope", () => {
  for (const level of ["member", "leader", "admin"]) {
    it("limits offline contacts for " + level, async () => {
      role = level === "admin" ? "admin" : "member";
      leads = level !== "member";
      filters.length = 0;
      await getOfflineBundle("org", "user");
      expect(filters).toHaveLength(level === "member" ? 0 : 2);
      for (const params of filters) {
        expect(params).toContain("org");
        expect(params.includes("led-team")).toBe(level === "leader");
      }
    });
  }
});
