import { notFoundError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import { assertCanReorder, assertTaskModule } from "../policy";
import { reorderTasksSchema } from "../schemas";
import type { TaskDeps } from "./types";

export async function reorderTasks(deps: TaskDeps, actor: ActorContext, input: unknown) {
  const organizationId = await assertTaskModule(deps, actor);
  assertCanReorder(actor);
  const { orderedIds } = reorderTasksSchema.parse(input);
  for (const id of orderedIds) {
    if (!(await deps.tasks.findById(organizationId, id))) throw notFoundError("Task");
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
