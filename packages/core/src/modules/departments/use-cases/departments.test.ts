import { describe, expect, it } from "bun:test";
import { createAppDeps } from "../../../container";
import { departmentModuleSchema } from "../schemas";
import { createActorContext } from "../../../shared/actor";
import { FixedClock } from "../../../shared/clock";
import { createDepartment } from "./create-department";
import { getDepartment } from "./get-department";
import { setDepartmentLeader } from "./set-leader";
import { setExperience } from "./set-experience";
import { setDepartmentModule } from "./toggle-module";

const now = new Date("2026-01-01T12:00:00.000Z");
const base = {
  userId: "admin-1",
  email: "admin@church.test",
  organizationId: "org-1",
  personId: "person-admin",
  role: "admin" as const,
  requestId: "r1",
  authType: "session" as const,
};
const admin = createActorContext(base);
const volunteer = createActorContext({ ...base, userId: "u2", role: "member", personId: "person-2" });
const leader = createActorContext({ ...base, userId: "u3", role: "member", personId: "person-3", ledDepartmentIds: ["dept-1"] });

function setup() {
  const deps = createAppDeps({ clock: new FixedClock(now) });
  return deps;
}

describe("department use cases", () => {
  it("creates ministries only as admin", async () => {
    const deps = setup();
    const department = await createDepartment(deps, admin, { name: "Louvor" });
    expect(department.organizationId).toBe("org-1");
    await expect(createDepartment(deps, volunteer, { name: "Hack" })).rejects.toThrow("Only church administrators");
  });

  it("hides experience levels from regular volunteers", async () => {
    const deps = setup();
    await deps.departments.create("org-1", { name: "Louvor" });
    const withLeader = createActorContext({ ...leader, ledDepartmentIds: ["dept-1"] });
    await deps.departments.addMember("org-1", "dept-1", "person-admin", true);
    await deps.departments.addMember("org-1", "dept-1", "person-2", false);
    await deps.departments.setExperience("org-1", "dept-1", "person-2", "fn-1", "advanced");
    const leaderView = await getDepartment(deps, withLeader, "dept-1");
    expect(leaderView.canSeeExperience).toBe(true);
    expect(leaderView.members.find((m) => m.personId === "person-2")?.experienceLevels[0].level).toBe("advanced");
    const volunteerView = await getDepartment(deps, volunteer, "dept-1");
    expect(volunteerView.canSeeExperience).toBe(false);
    expect(volunteerView.members.find((m) => m.personId === "person-2")?.experienceLevels).toEqual([]);
  });

  it("restricts leader assignment to admins", async () => {
    const deps = setup();
    await deps.departments.create("org-1", { name: "Louvor" });
    await deps.departments.addMember("org-1", "dept-1", "person-2", false);
    await expect(setDepartmentLeader(deps, leader, "dept-1", "person-2", true)).rejects.toThrow("Only church administrators");
    await expect(setDepartmentLeader(deps, admin, "dept-1", "person-2", true)).resolves.toMatchObject({ isLeader: true });
  });

  it("requires the church rehearsals module for the toggle and blocks impersonation", async () => {
    const deps = setup();
    await deps.departments.create("org-1", { name: "Louvor" });
    await expect(setDepartmentModule(deps, admin, "dept-1", { moduleKey: "rehearsals", enabled: true })).rejects.toThrow("disabled");
    await deps.permissions.setModuleEnabled("org-1", "rehearsals", true);
    await expect(setDepartmentModule(deps, admin, "dept-1", { moduleKey: "rehearsals", enabled: true })).resolves.toMatchObject({ enabled: true });
    const impersonating = createActorContext({ ...admin, impersonatorId: "platform-1" });
    await expect(setDepartmentModule(deps, impersonating, "dept-1", { moduleKey: "rehearsals", enabled: true })).rejects.toThrow("impersonation");
  });

  it("validates module keys and checks the church module barrier for every enabled module", async () => {
    expect(() => departmentModuleSchema.parse({ moduleKey: "bogus", enabled: true })).toThrow();
    const deps = setup();
    await deps.departments.create("org-1", { name: "Louvor" });
    await expect(
      setDepartmentModule(deps, admin, "dept-1", { moduleKey: "tasks", enabled: true }),
    ).rejects.toThrow("disabled");
    await deps.permissions.setModuleEnabled("org-1", "tasks", true);
    await expect(
      setDepartmentModule(deps, admin, "dept-1", { moduleKey: "tasks", enabled: true }),
    ).resolves.toMatchObject({ moduleKey: "tasks", enabled: true });
  });

  it("restricts experience writes to leaders and admins", async () => {
    const deps = setup();
    await deps.departments.create("org-1", { name: "Louvor" });
    await deps.departments.addMember("org-1", "dept-1", "person-2", false);
    await expect(setExperience(deps, volunteer, "dept-1", "person-2", { functionId: "fn-1", level: "advanced" })).rejects.toThrow("Only administrators");
  });
});
