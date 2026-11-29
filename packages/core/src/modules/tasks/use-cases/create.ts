import type { ActorContext } from "../../../shared/actor";
import { assertCanCreateTask, assertTaskModule } from "../policy";
import { taskSchema } from "../schemas";
import type { TaskDeps } from "./types";

export async function createTask(deps: TaskDeps, actor: ActorContext, input: unknown) {
  const organizationId = await assertTaskModule(deps, actor);
  const parsed = taskSchema.parse(input);
  assertCanCreateTask(actor, parsed);
  const task = await deps.tasks.create(organizationId, { ...parsed, createdById: actor.userId });
  await deps.tasks.createAudit(organizationId, {
    taskId: task.id,
    actorId: actor.userId,
    action: "created",
    details: { visibility: task.visibility, delegationType: task.delegationType },
  });
  return task;
}
