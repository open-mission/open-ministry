import { expect, it, mock } from "bun:test";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

mock.module("server-only", () => ({}));

const person = { id: "person", name: "Name", organizationId: "church", user: null };
const foreign = { ...person, id: "other", organizationId: "other" };
const department = {
  id: "team", organizationId: "church", name: "Team", functions: [],
  members: [person, foreign].map((item) => ({ personId: item.id, person: item, isLeader: false })),
};
const assignment = {
  departmentId: "team", functionId: "role", personId: person.id, person,
  function: { name: "Role", departmentId: "team" },
};
const read = mock(async ({ where }: { where: SQL }) => {
  const query = new PgDialect().sqlToQuery(where);
  expect(query.params).toEqual(["church", "event"]);
  expect(query.sql).toContain("organization_id");
  return {
    id: "event", organizationId: "church", startsAt: new Date(), kind: "service",
    departments: [{ department }, { department: { ...department, id: "outside", organizationId: "other" } }],
    functions: [],
    schedule: { assignments: [
      { ...assignment, id: "valid" },
      { ...assignment, id: "invalid-person", person: foreign, personId: foreign.id },
      { ...assignment, id: "invalid-role", function: { name: "Role", departmentId: "outside" } },
    ] },
  };
});
mock.module("@/db", () => ({ db: { query: { event: { findFirst: read } } } }));
const { createDrizzleEventRepository } = await import("@/api/v1/adapters/drizzle/events");

it("reads the roster once and drops inconsistent tenant and department links", async () => {
  const data = await createDrizzleEventRepository().findTeams("church", "event");
  expect(read).toHaveBeenCalledTimes(1);
  expect(data?.departments.map((item) => item.id)).toEqual(["team"]);
  expect(data?.departments[0]?.members.map((item) => item.personId)).toEqual(["person"]);
  expect(data?.assignments.map((item) => item.id)).toEqual(["valid"]);
});
