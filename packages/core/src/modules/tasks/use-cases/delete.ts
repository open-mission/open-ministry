import { notFoundError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import { assertCanManageTask, assertTaskModule } from "../policy";
import type { TaskDeps } from "./types";

export async function deleteTask(deps: TaskDeps, actor: ActorContext, taskId: string) {
  const organizationId = await assertTaskModule(deps, actor);
  const task = await deps.tasks.findById(organizationId, taskId);
  if (!task) throw notFoundError("Task");
  assertCanManageTask(actor, task);
  await deps.tasks.createAudit(organizationId, {
    taskId,
    actorId: actor.userId,
    action: "deleted",
    details: { title: task.title },
  });
  await deps.tasks.remove(organizationId, taskId);
  return { id: taskId };
}
