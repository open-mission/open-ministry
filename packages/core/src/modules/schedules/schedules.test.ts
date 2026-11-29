import { describe, expect, it } from "bun:test";
import { createAppDeps } from "../../container";
import { createActorContext } from "../../shared/actor";
import { FixedClock } from "../../shared/clock";
import { assignPerson } from "./use-cases/assign-person";
import { respondAssignment } from "./use-cases/respond-assignment";
import { requestSubstitution, answerSubstitution } from "./use-cases/substitution";
import { listSchedule } from "./use-cases/list-schedule";

const now = new Date("2026-12-10T10:00:00.000Z");
const base = {
  userId: "leader-1",
  email: "leader@church.test",
  organizationId: "org-1",
  personId: "person-leader",
  role: "member" as const,
  requestId: "r1",
  authType: "session" as const,
};
const leader = createActorContext({ ...base, ledDepartmentIds: ["dept-1"] });
const volunteer = createActorContext({ ...base, userId: "u2", personId: "person-2", role: "member" });
const outsider = createActorContext({ ...base, userId: "u3", personId: "person-3", role: "member" });

function setup() {
  const deps = createAppDeps({ clock: new FixedClock(now) });
  return deps;
}

async function seed(deps: ReturnType<typeof setup>) {
  await deps.permissions.setModuleEnabled("org-1", "schedules", true);
  const event = await deps.events.create("org-1", {
    title: "Culto",
    kind: "service",
    startsAt: new Date("2026-12-13T09:00:00.000Z"),
    endsAt: new Date("2026-12-13T11:00:00.000Z"),
    recurrence: "none",
    recurrenceInterval: 1,
    departmentIds: ["dept-1"],
  });
  return event;
}

describe("schedules", () => {
  it("lets leaders assign members of their department, not outsiders", async () => {
    const deps = setup();
    const event = await seed(deps);
    await expect(
      assignPerson(deps, volunteer, {
        eventId: event.id,
        departmentId: "dept-1",
        functionId: "fn-1",
        personId: "person-2",
      }),
    ).rejects.toThrow("Only administrators and department leaders");
    const assignment = await assignPerson(deps, leader, {
      eventId: event.id,
      departmentId: "dept-1",
      functionId: "fn-1",
      personId: "person-2",
    });
    expect(assignment.personId).toBe("person-2");
  });

  it("blocks scheduling someone with an active date conflict", async () => {
    const deps = setup();
    const event = await seed(deps);
    await deps.availability.saveUnavailability("org-1", "person-2", {
      date: "2026-12-13",
      allDay: true,
      periods: [],
    });
    await expect(
      assignPerson(deps, leader, {
        eventId: event.id,
        departmentId: "dept-1",
        functionId: "fn-1",
        personId: "person-2",
      }),
    ).rejects.toThrow("unavailable");
  });

  it("allows one-touch response only by owner or leader", async () => {
    const deps = setup();
    const event = await seed(deps);
    const assignment = await assignPerson(deps, leader, {
      eventId: event.id,
      departmentId: "dept-1",
      functionId: "fn-1",
      personId: "person-2",
    });
    await expect(
      respondAssignment(deps, outsider, { assignmentId: assignment.id, status: "confirmed" }),
    ).rejects.toThrow("Only the assigned volunteer or a leader");
    expect(
      (await respondAssignment(deps, volunteer, { assignmentId: assignment.id, status: "confirmed" })).status,
    ).toBe("confirmed");
  });

  it("records substitution requests and applies an accepted replacement", async () => {
    const deps = setup();
    const event = await seed(deps);
    const assignment = await assignPerson(deps, leader, {
      eventId: event.id,
      departmentId: "dept-1",
      functionId: "fn-1",
      personId: "person-2",
    });
    const request = await requestSubstitution(deps, volunteer, {
      assignmentId: assignment.id,
      candidatePersonId: "person-9",
    });
    expect(request.status).toBe("pending");
    const answered = await answerSubstitution(deps, leader, { requestId: request.id, status: "accepted" });
    expect(answered.status).toBe("accepted");
    const schedule = await listSchedule(deps, leader, event.id);
    expect(schedule.assignments[0].personId).toBe("person-9");
  });
});
