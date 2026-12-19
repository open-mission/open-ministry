import { describe, expect, it } from "bun:test";
import { createAppDeps } from "../../../container";
import { createActorContext } from "../../../shared/actor";
import type { EventTeamsRecord } from "../ports";
import { getEventTeams } from "./get-event-teams";

const startsAt = new Date(2026, 11, 13, 9);
const projection: EventTeamsRecord = {
  id: "event-1",
  organizationId: "org-1",
  startsAt,
  kind: "service",
  departments: [{
    id: "dept-1",
    name: "Louvor",
    functions: [{ id: "fn-vocal", name: "Vocal" }, { id: "fn-guitar", name: "Violão" }],
    members: [{
      personId: "person-1",
      isLeader: true,
      person: {
        id: "person-1", name: "Ana", email: "ana@example.org", image: "/ana.png", userId: "user-1",
        userName: "Ana User", userImage: "/ana-user.png",
      },
    }],
  }],
  functionRequirements: [{ departmentId: "dept-1", functionId: "fn-vocal" }],
  assignments: [{
    id: "assignment-1", departmentId: "dept-1", functionId: "fn-guitar", personId: "person-1",
    person: {
      id: "person-1", name: "Ana", email: "ana@example.org", image: "/ana.png", userId: "user-1",
      userName: "Ana User", userImage: "/ana-user.png",
    },
    functionName: "Violão",
  }],
};

describe("getEventTeams", () => {
  it("filters configured functions, preserves assignments, and limits availability to relevant people", async () => {
    const deps = createAppDeps();
    await deps.permissions.setModuleEnabled("org-1", "agenda", true);
    deps.events.findTeams = async (organizationId, eventId) =>
      organizationId === "org-1" && eventId === "event-1" ? projection : null;
    await deps.availability.saveUnavailability("org-1", "person-1", {
      date: "2026-12-13", reason: "Compromisso", allDay: true, periods: [],
    });
    await deps.availability.saveUnavailability("org-1", "other-person", {
      date: "2026-12-13", reason: "Private", allDay: true, periods: [],
    });
    const actor = createActorContext({
      userId: "admin-1", email: "admin@example.org", organizationId: "org-1", role: "admin",
      requestId: "request-1", authType: "session",
    });

    const result = await getEventTeams(deps, actor, "event-1");
    expect(result.departments[0]?.functions).toEqual([{ id: "fn-vocal", name: "Vocal" }]);
    expect(result.assignments).toHaveLength(1);
    expect(result.assignments[0]?.function).toEqual({ name: "Violão" });
    expect(result.assignments[0]?.person).toEqual({
      name: "Ana User", email: null, image: "/ana-user.png", birthday: null, userId: "user-1",
    });
    expect(result.unavailablePeopleMap).toEqual({ "person-1": { isBlocked: true, reason: "Compromisso" } });
  });

  it("limits member options and email to the departments the viewer leads", async () => {
    const deps = createAppDeps();
    await deps.permissions.setModuleEnabled("org-1", "agenda", true);
    deps.departments.hasModuleInAny = async () => true;
    const team = projection.departments[0]!;
    const leader = team.members[0]!;
    deps.events.findTeams = async () => ({
      ...projection,
      departments: [team, {
        ...team, id: "dept-2", members: [
          { ...leader, personId: "leader-2", person: { ...leader.person!, userId: "user-2" } },
          { ...leader, personId: "member-2", isLeader: false },
        ],
      }],
    });
    const actor = createActorContext({
      userId: "user-1", email: "ana@example.org", organizationId: "org-1", role: "member",
      requestId: "request-3", authType: "session", departmentIds: ["dept-1"], ledDepartmentIds: ["dept-1"],
    });
    const result = await getEventTeams(deps, actor, "event-1");
    expect(result.departments[0]?.members[0]?.person.email).toBe("ana@example.org");
    expect(result.departments[1]?.members).toHaveLength(1);
    expect(result.departments[1]?.members[0]?.person.email).toBeNull();
    expect(result.assignments[0]?.person.email).toBeNull();
  });

  it("rejects rehearsals and cross-tenant event lookups", async () => {
    const deps = createAppDeps();
    await deps.permissions.setModuleEnabled("org-1", "agenda", true);
    deps.events.findTeams = async (organizationId, eventId) =>
      organizationId === "org-1" && eventId === "rehearsal-1"
        ? { ...projection, kind: "rehearsal" }
        : null;
    const actor = createActorContext({
      userId: "admin-1", email: "admin@example.org", organizationId: "org-1", role: "admin",
      requestId: "request-2", authType: "session",
    });

    await expect(getEventTeams(deps, actor, "other-org-event")).rejects.toThrow("not found");
    await expect(getEventTeams(deps, actor, "rehearsal-1")).rejects.toThrow("not found");
  });
});
