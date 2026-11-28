import { describe, expect, it } from "bun:test";
import { createAppDeps } from "../../container";
import { createActorContext } from "../../shared/actor";
import { FixedClock } from "../../shared/clock";
import { assertCanCreateEvent } from "../events/policy";
import { requestSubstitution, answerSubstitution } from "./use-cases/substitution";
import { getWeekly } from "../availability/use-cases/get-weekly";

const now = new Date("2026-12-10T10:00:00.000Z");
const leader = createActorContext({
  userId: "leader-1",
  email: "leader@church.test",
  organizationId: "org-1",
  personId: "person-1",
  role: "member",
  ledDepartmentIds: ["dept-a"],
  requestId: "r1",
  authType: "session",
});

function setup() {
  return createAppDeps({ clock: new FixedClock(now) });
}

describe("schedule security regressions", () => {
  it("requires a leader to control every department in an event", () => {
    expect(() => assertCanCreateEvent(leader, ["dept-a"])).not.toThrow();
    expect(() => assertCanCreateEvent(leader, ["dept-a", "dept-b"])).toThrow("cannot create events");
  });

  it("requires the schedules module and blocks impersonation on substitution requests", async () => {
    const deps = setup();
    const event = await deps.events.create("org-1", {
      title: "Culto",
      kind: "service",
      startsAt: new Date("2026-12-13T09:00:00.000Z"),
      endsAt: new Date("2026-12-13T11:00:00.000Z"),
      recurrence: "none",
      recurrenceInterval: 1,
      departmentIds: ["dept-a"],
    });
    const assignment = await deps.schedules.assign("org-1", {
      eventId: event.id,
      departmentId: "dept-a",
      functionId: "fn-1",
      personId: "person-2",
    });
    await expect(
      requestSubstitution(deps, leader, { assignmentId: assignment.id }),
    ).rejects.toThrow("disabled");
    await deps.permissions.setModuleEnabled("org-1", "schedules", true);
    await expect(
      requestSubstitution(deps, createActorContext({ ...leader, impersonatorId: "op-1" }), {
        assignmentId: assignment.id,
      }),
    ).rejects.toThrow("impersonation");
  });

  it("rejects replay of an answered substitution request", async () => {
    const deps = setup();
    await deps.permissions.setModuleEnabled("org-1", "schedules", true);
    const event = await deps.events.create("org-1", {
      title: "Culto",
      kind: "service",
      startsAt: new Date("2026-12-13T09:00:00.000Z"),
      endsAt: new Date("2026-12-13T11:00:00.000Z"),
      recurrence: "none",
      recurrenceInterval: 1,
      departmentIds: ["dept-a"],
    });
    const assignment = await deps.schedules.assign("org-1", {
      eventId: event.id,
      departmentId: "dept-a",
      functionId: "fn-1",
      personId: "person-2",
    });
    const request = await deps.schedules.createSubstitution("org-1", { assignmentId: assignment.id }, "u1");
    await answerSubstitution(deps, leader, { requestId: request.id, status: "declined" });
    await expect(
      answerSubstitution(deps, leader, { requestId: request.id, status: "accepted" }),
    ).rejects.toThrow("already been answered");
  });

  it("does not let peers read another member weekly notes", async () => {
    const deps = setup();
    await expect(getWeekly(deps, leader, "person-2")).rejects.toThrow("cannot view availability");
  });
});
