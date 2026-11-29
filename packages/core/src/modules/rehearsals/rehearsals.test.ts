import { describe, expect, it } from "bun:test";
import { createAppDeps } from "../../container";
import { createActorContext } from "../../shared/actor";
import { FixedClock } from "../../shared/clock";
import { createRehearsal, listRehearsals } from "./use-cases/manage-rehearsals";
import { listAttendance, markAttendance } from "./use-cases/attendance";

const now = new Date("2026-12-10T10:00:00.000Z");
const leader = createActorContext({
  userId: "leader-1",
  email: "leader@church.test",
  organizationId: "org-1",
  personId: "person-1",
  role: "member",
  ledDepartmentIds: ["dept-1"],
  requestId: "r1",
  authType: "session",
});
const volunteer = createActorContext({ ...leader, role: "member", ledDepartmentIds: [] });

const input = {
  departmentId: "dept-1",
  title: "Ensaio",
  startsAt: new Date("2026-12-12T19:00:00.000Z"),
  endsAt: new Date("2026-12-12T20:30:00.000Z"),
  songIds: [],
};

describe("rehearsals", () => {
  it("requires church and department rehearsals modules", async () => {
    const deps = createAppDeps({ clock: new FixedClock(now) });
    await deps.departments.create("org-1", { name: "Louvor" });
    await expect(createRehearsal(deps, leader, input)).rejects.toThrow("disabled");
    await deps.permissions.setModuleEnabled("org-1", "rehearsals", true);
    await expect(createRehearsal(deps, leader, input)).rejects.toThrow("not enabled for this department");
    await deps.departments.setModule("org-1", "dept-1", "rehearsals", true);
    const rehearsal = await createRehearsal(deps, leader, input);
    expect(rehearsal.kind).toBe("rehearsal");
    expect((await listRehearsals(deps, leader, "dept-1"))).toHaveLength(1);
  });

  it("restricts attendance marking to leaders and records presence", async () => {
    const deps = createAppDeps({ clock: new FixedClock(now) });
    await deps.departments.create("org-1", { name: "Louvor" });
    await deps.permissions.setModuleEnabled("org-1", "rehearsals", true);
    await deps.departments.setModule("org-1", "dept-1", "rehearsals", true);
    const rehearsal = await createRehearsal(deps, leader, input);
    await expect(
      markAttendance(deps, volunteer, rehearsal.id, { personId: "person-2", status: "present" }),
    ).rejects.toThrow("Only administrators and department leaders");
    await markAttendance(deps, leader, rehearsal.id, { personId: "person-2", status: "present" });
    expect((await listAttendance(deps, leader, rehearsal.id))[0].status).toBe("present");
  });
});
