import { notFoundError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import { assertCanCreateTask, assertCanManageTask, assertTaskModule } from "../policy";
import { taskSchema, updateTaskSchema } from "../schemas";
import type { TaskDeps } from "./types";

export async function updateTask(
  deps: TaskDeps,
  actor: ActorContext,
  taskId: string,
  input: unknown,
) {
  const organizationId = await assertTaskModule(deps, actor);
  const current = await deps.tasks.findById(organizationId, taskId);
  if (!current) throw notFoundError("Task");
  assertCanManageTask(actor, current);
  const patch = updateTaskSchema.parse(input);
  const merged = taskSchema.parse({ ...current, ...patch });
  if (merged.visibility !== current.visibility || merged.departmentId !== current.departmentId) {
    assertCanCreateTask(actor, merged);
  }
  const task = await deps.tasks.update(organizationId, taskId, merged);
  await deps.tasks.createAudit(organizationId, {
    taskId,
    actorId: actor.userId,
    action: "updated",
    details: { fields: Object.keys(patch) },
  });
  return task;
}
