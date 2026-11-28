import {
  isOrganizationAdmin,
  requireNotImpersonating,
  requireOrganizationId,
  type ActorContext,
} from "../../shared/actor";
import { forbiddenError } from "../../shared/errors";
import { assertModuleEnabled } from "../permissions/policy";
import type { PermissionRepositoryPort } from "../permissions/ports";
import type { TaskRecord, TaskViewActor } from "./ports";
import type { TaskInput } from "./schemas";

export interface TaskAccessDeps {
  readonly permissions: PermissionRepositoryPort;
}

const isAdminLike = (actor: TaskViewActor): boolean =>
  actor.role === "owner" || actor.role === "admin";

export async function assertTaskModule(deps: TaskAccessDeps, actor: ActorContext): Promise<string> {
  const organizationId = requireOrganizationId(actor);
  await assertModuleEnabled(deps.permissions, actor, "tasks");
  return organizationId;
}

export const isTaskCreator = (actor: TaskViewActor, task: TaskRecord): boolean =>
  task.createdById === actor.userId;

export const isTaskAssignee = (actor: TaskViewActor, task: TaskRecord): boolean =>
  Boolean(task.assigneeId && task.assigneeId === actor.userId);

export const isTaskAssigneeOrCreator = (actor: TaskViewActor, task: TaskRecord): boolean =>
  isTaskCreator(actor, task) || isTaskAssignee(actor, task);

const leadsTaskDepartment = (actor: TaskViewActor, task: TaskRecord): boolean =>
  Boolean(task.departmentId && actor.ledDepartmentIds.includes(task.departmentId));

/**
 * Personal tasks are private even from administrators. Department tasks respect
 * individual vs shared delegation; organization tasks are visible to everyone.
 */
export function canViewTask(
  actor: TaskViewActor,
  task: TaskRecord,
  isAssigneeOrCreator = isTaskAssigneeOrCreator(actor, task),
): boolean {
  if (task.visibility === "personal") return isAssigneeOrCreator;
  if (task.visibility === "department") {
    if (isAssigneeOrCreator) return true;
    if (!task.departmentId) return false;
    if (isAdminLike(actor) || leadsTaskDepartment(actor, task)) return true;
    if (task.delegationType === "individual") return false;
    return actor.departmentIds.includes(task.departmentId);
  }
  return true;
}

export function assertCanViewTask(actor: ActorContext, task: TaskRecord): void {
  if (!canViewTask(actor, task)) {
    throw forbiddenError("You do not have access to this task.");
  }
}

/** Only administrators or leaders may create tasks outside their private scope. */
export function assertCanCreateTask(actor: ActorContext, input: TaskInput): void {
  requireNotImpersonating(actor);
  if (input.visibility === "personal") return;
  if (isOrganizationAdmin(actor)) return;
  if (
    input.visibility === "department" &&
    input.departmentId &&
    (actor.ledDepartmentIds.includes(input.departmentId) ||
      actor.departmentIds.includes(input.departmentId))
  ) {
    return;
  }
  throw forbiddenError("Only administrators or members of the department can create shared tasks.");
}

/** Creators own their tasks; admins and department leaders manage shared work only. */
export function assertCanManageTask(actor: ActorContext, task: TaskRecord): void {
  requireNotImpersonating(actor);
  if (task.visibility === "personal") {
    if (isTaskCreator(actor, task)) return;
    throw forbiddenError("Only the creator can manage a personal task.");
  }
  if (isTaskCreator(actor, task) || isOrganizationAdmin(actor)) return;
  if (task.visibility === "department" && leadsTaskDepartment(actor, task)) return;
  throw forbiddenError("Only the creator, an administrator or the department leader can manage this task.");
}

export function assertCanPin(actor: ActorContext, task: TaskRecord): void {
  requireNotImpersonating(actor);
  if (task.visibility === "personal") {
    if (isTaskAssigneeOrCreator(actor, task)) return;
    throw forbiddenError("Only the owner or assignee can pin a personal task.");
  }
  if (isTaskCreator(actor, task) || isOrganizationAdmin(actor)) return;
  if (task.visibility === "department") {
    if (leadsTaskDepartment(actor, task)) return;
    if (task.delegationType === "individual" && isTaskAssignee(actor, task)) return;
  }
  throw forbiddenError("You cannot pin this task.");
}

export function assertCanSetStatus(actor: ActorContext, task: TaskRecord): void {
  requireNotImpersonating(actor);
  if (task.visibility === "personal") {
    if (isTaskAssigneeOrCreator(actor, task)) return;
    throw forbiddenError("Only the owner or assignee can change the status of a personal task.");
  }
  if (isOrganizationAdmin(actor) || isTaskAssigneeOrCreator(actor, task)) return;
  if (task.visibility === "department") {
    if (leadsTaskDepartment(actor, task)) return;
    if (task.delegationType === "shared" && task.departmentId && actor.departmentIds.includes(task.departmentId)) {
      return;
    }
  }
  throw forbiddenError("You cannot change the status of this task.");
}

export function assertCanReorder(actor: ActorContext): void {
  requireNotImpersonating(actor);
}
