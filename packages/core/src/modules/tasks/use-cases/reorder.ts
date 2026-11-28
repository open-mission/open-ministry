import { notFoundError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import { assertCanManageTask, assertCanReorder, assertTaskModule } from "../policy";
import { reorderTasksSchema } from "../schemas";
import type { TaskDeps } from "./types";

export async function reorderTasks(deps: TaskDeps, actor: ActorContext, input: unknown) {
  const organizationId = await assertTaskModule(deps, actor);
  assertCanReorder(actor);
  const { orderedIds } = reorderTasksSchema.parse(input);
  for (const id of orderedIds) {
    const task = await deps.tasks.findById(organizationId, id);
    if (!task) throw notFoundError("Task");
    assertCanManageTask(actor, task);
  }
  await deps.tasks.reorder(organizationId, orderedIds);
  await deps.tasks.createAudit(organizationId, {
    taskId: orderedIds[0],
    actorId: actor.userId,
    action: "reordered",
    details: { count: orderedIds.length },
  });
  return { orderedIds };
}
