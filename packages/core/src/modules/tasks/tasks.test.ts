import { describe, expect, it } from "bun:test";
import { createActorContext } from "../../shared/actor";
import { FixedClock } from "../../shared/clock";
import { createInMemoryPermissionRepository } from "../permissions/repository";
import { canViewTask } from "./policy";
import { createInMemoryTaskRepository } from "./repository";
import { taskSchema } from "./schemas";
import type { TaskDeps } from "./use-cases/types";
import { createTask } from "./use-cases/create";
import { deleteTask } from "./use-cases/delete";
import { getTask } from "./use-cases/get";
import { listTaskAudit } from "./use-cases/list-audit";
import { listTasks } from "./use-cases/list";
import { pinTask } from "./use-cases/pin";
import { reorderTasks } from "./use-cases/reorder";
import { setTaskStatus } from "./use-cases/set-status";
import { updateTask } from "./use-cases/update";

const now = new Date("2026-11-28T10:00:00.000Z");
const base = {
  email: "user@church.test",
  organizationId: "org-1",
  role: "member" as const,
  requestId: "r1",
  authType: "session" as const,
};
const admin = createActorContext({ ...base, userId: "admin-1", role: "admin" });
const alice = createActorContext({ ...base, userId: "alice", departmentIds: ["dept-1"] });
const bob = createActorContext({ ...base, userId: "bob", departmentIds: ["dept-1"] });
const leader = createActorContext({
  ...base,
  userId: "leader-1",
  departmentIds: ["dept-1"],
  ledDepartmentIds: ["dept-1"],
});
const outsider = createActorContext({ ...base, userId: "outsider", departmentIds: [] });
const impersonating = createActorContext({ ...alice, impersonatorId: "platform-1" });

function setup() {
  const clock = new FixedClock(now);
  const permissions = createInMemoryPermissionRepository(clock);
  const tasks = createInMemoryTaskRepository(clock);
  const deps: TaskDeps = { tasks, permissions };
  return { deps, permissions };
}

async function enable(deps: TaskDeps, organizationId = "org-1") {
  await deps.permissions.setModuleEnabled(organizationId, "tasks", true);
}

describe("tasks policy and module gate", () => {
  it("requires the tasks module for reads and writes", async () => {
    const { deps } = setup();
    await expect(listTasks(deps, admin, {})).rejects.toThrow("disabled");
    await enable(deps);
    expect((await listTasks(deps, admin, {})).items).toEqual([]);
  });

  it("keeps personal tasks private even from administrators", async () => {
    const { deps } = setup();
    await enable(deps);
    const personal = await createTask(deps, alice, { title: "My private note", visibility: "personal" });
    expect(canViewTask(admin, personal, false)).toBe(false);
    await expect(getTask(deps, admin, personal.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const listed = await listTasks(deps, admin, {});
    expect(listed.items.some((item) => item.id === personal.id)).toBe(false);
    expect((await getTask(deps, alice, personal.id)).id).toBe(personal.id);

    const assigned = await createTask(deps, alice, {
      title: "Assigned private note",
      visibility: "personal",
      assigneeId: "bob",
    });
    expect((await getTask(deps, bob, assigned.id)).id).toBe(assigned.id);
    await expect(updateTask(deps, admin, assigned.id, { title: "Hack" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(deleteTask(deps, admin, assigned.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      setTaskStatus(deps, admin, assigned.id, { status: "completed" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      setTaskStatus(deps, bob, assigned.id, { status: "completed" }),
    ).resolves.toMatchObject({ status: "completed" });
  });

  it("denies admins changing the status of another user's personal task", async () => {
    const { deps } = setup();
    await enable(deps);
    const personal = await createTask(deps, alice, { title: "Private", visibility: "personal" });
    await expect(
      setTaskStatus(deps, admin, personal.id, { status: "completed" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await setTaskStatus(deps, alice, personal.id, { status: "in_progress" })).status).toBe(
      "in_progress",
    );
  });

  it("rejects unsafe URLs and department tasks without a department", () => {
    expect(() => taskSchema.parse({ title: "x", url: "javascript:alert(1)" })).toThrow();
    expect(() => taskSchema.parse({ title: "x", url: "data:text/html,x" })).toThrow();
    expect(taskSchema.parse({ title: "x", url: "https://example.com/task" }).url).toBe(
      "https://example.com/task",
    );
    expect(() => taskSchema.parse({ title: "x", visibility: "department" })).toThrow("departmentId");
  });
});

describe("tasks IDOR boundaries", () => {
  it("separates department individual tasks from shared team tasks", async () => {
    const { deps } = setup();
    await enable(deps);
    const shared = await createTask(deps, leader, {
      title: "Team task",
      visibility: "department",
      departmentId: "dept-1",
      delegationType: "shared",
    });
    expect((await getTask(deps, bob, shared.id)).id).toBe(shared.id);
    await expect(getTask(deps, outsider, shared.id)).rejects.toMatchObject({ code: "FORBIDDEN" });

    const individual = await createTask(deps, leader, {
      title: "Individual task",
      visibility: "department",
      departmentId: "dept-1",
      delegationType: "individual",
      assigneeId: "bob",
    });
    await expect(getTask(deps, alice, individual.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await getTask(deps, bob, individual.id)).id).toBe(individual.id);
    expect((await setTaskStatus(deps, bob, individual.id, { status: "completed" })).status).toBe(
      "completed",
    );
    await expect(updateTask(deps, bob, individual.id, { title: "Hack" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    const bobList = await listTasks(deps, bob, {});
    expect(bobList.items.map((item) => item.id)).toContain(individual.id);
    expect(bobList.items.map((item) => item.id)).toContain(shared.id);
    const outsiderList = await listTasks(deps, outsider, {});
    expect(outsiderList.items.map((item) => item.id)).not.toContain(shared.id);
    expect(outsiderList.items.map((item) => item.id)).not.toContain(individual.id);
  });

  it("blocks cross-tenant lookups and mixed-tenant reordering", async () => {
    const { deps } = setup();
    await enable(deps);
    await enable(deps, "org-2");
    const foreignActor = createActorContext({ ...admin, organizationId: "org-2" });
    const foreign = await createTask(deps, foreignActor, { title: "Foreign" });
    await expect(getTask(deps, admin, foreign.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const own = await createTask(deps, alice, { title: "Own" });
    await expect(reorderTasks(deps, alice, { orderedIds: [foreign.id, own.id] })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await reorderTasks(deps, alice, { orderedIds: [own.id] });
    expect((await getTask(deps, alice, own.id)).sortOrder).toBe(0);
    expect((await getTask(deps, foreignActor, foreign.id)).sortOrder).toBe(0);
  });

  it("keeps organization tasks visible but manageable only by creators and admins", async () => {
    const { deps } = setup();
    await enable(deps);
    await expect(createTask(deps, alice, { title: "Wide", visibility: "organization" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    const orgTask = await createTask(deps, admin, { title: "All church", visibility: "organization" });
    expect((await getTask(deps, outsider, orgTask.id)).id).toBe(orgTask.id);
    await expect(updateTask(deps, bob, orgTask.id, { title: "Hack" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(setTaskStatus(deps, bob, orgTask.id, { status: "completed" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect((await setTaskStatus(deps, admin, orgTask.id, { status: "completed" })).status).toBe(
      "completed",
    );
  });

  it("blocks visibility and department escalation through task updates", async () => {
    const { deps } = setup();
    await enable(deps);
    const personal = await createTask(deps, alice, { title: "Private", visibility: "personal" });
    await expect(
      updateTask(deps, alice, personal.id, { visibility: "organization" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      updateTask(deps, alice, personal.id, { visibility: "department", departmentId: "dept-2" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await updateTask(deps, alice, personal.id, { title: "Renamed" })).title).toBe("Renamed");
    expect((await getTask(deps, alice, personal.id)).visibility).toBe("personal");
  });

  it("denies reordering tasks the actor cannot manage", async () => {
    const { deps } = setup();
    await enable(deps);
    const personal = await createTask(deps, alice, { title: "Private", visibility: "personal" });
    const own = await createTask(deps, bob, { title: "Bob's task" });
    const originalOrder = own.sortOrder;
    await expect(
      reorderTasks(deps, bob, { orderedIds: [personal.id, own.id] }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await getTask(deps, bob, own.id)).sortOrder).toBe(originalOrder);
    await expect(
      reorderTasks(deps, admin, { orderedIds: [personal.id] }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      reorderTasks(deps, alice, { orderedIds: [personal.id] }),
    ).resolves.toMatchObject({ orderedIds: [personal.id] });
  });

  it("blocks impersonation on reads and mutations", async () => {
    const { deps } = setup();
    await enable(deps);
    await expect(listTasks(deps, impersonating, {})).rejects.toThrow(/impersonat/);
    await expect(createTask(deps, impersonating, { title: "Nope" })).rejects.toThrow(/impersonat/);
    const task = await createTask(deps, alice, { title: "Mine" });
    await expect(updateTask(deps, impersonating, task.id, { title: "Hack" })).rejects.toThrow(
      /impersonat/,
    );
    await expect(deleteTask(deps, impersonating, task.id)).rejects.toThrow(/impersonat/);
    await expect(pinTask(deps, impersonating, task.id, { pinned: true })).rejects.toThrow(
      /impersonat/,
    );
  });
});

describe("tasks audit", () => {
  it("records actions, enforces visibility and survives deletion", async () => {
    const { deps } = setup();
    await enable(deps);
    const task = await createTask(deps, alice, { title: "Audited" });
    await setTaskStatus(deps, alice, task.id, { status: "in_progress" });
    await pinTask(deps, alice, task.id, { pinned: true });
    await deleteTask(deps, alice, task.id);

    const logs = await listTaskAudit(deps, alice, { taskId: task.id });
    expect(logs.items.map((item) => item.action)).toEqual(
      expect.arrayContaining(["created", "status_changed", "pinned", "deleted"]),
    );
    expect(logs.items.every((item) => item.organizationId === "org-1")).toBe(true);
    const adminLogs = await listTaskAudit(deps, admin, { taskId: task.id });
    expect(adminLogs.items).toEqual([]);
  });
});
