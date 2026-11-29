import { notFoundError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import { assertCanSetStatus, assertTaskModule } from "../policy";
import { setTaskStatusSchema } from "../schemas";
import type { TaskDeps } from "./types";

export async function setTaskStatus(
  deps: TaskDeps,
  actor: ActorContext,
  taskId: string,
  input: unknown,
) {
  const organizationId = await assertTaskModule(deps, actor);
  const { status } = setTaskStatusSchema.parse(input);
  const task = await deps.tasks.findById(organizationId, taskId);
  if (!task) throw notFoundError("Task");
  assertCanSetStatus(actor, task);
  const updated = await deps.tasks.setStatus(organizationId, taskId, status);
  await deps.tasks.createAudit(organizationId, {
    taskId,
    actorId: actor.userId,
    action: "status_changed",
    details: { from: task.status, to: status },
  });
  return updated;
}
