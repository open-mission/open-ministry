import { notFoundError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import { assertCanPin, assertTaskModule } from "../policy";
import { pinTaskSchema } from "../schemas";
import type { TaskDeps } from "./types";

export async function pinTask(
  deps: TaskDeps,
  actor: ActorContext,
  taskId: string,
  input: unknown,
) {
  const organizationId = await assertTaskModule(deps, actor);
  const { pinned } = pinTaskSchema.parse(input);
  const task = await deps.tasks.findById(organizationId, taskId);
  if (!task) throw notFoundError("Task");
  assertCanPin(actor, task);
  const updated = await deps.tasks.pin(organizationId, taskId, pinned);
  await deps.tasks.createAudit(organizationId, {
    taskId,
    actorId: actor.userId,
    action: pinned ? "pinned" : "unpinned",
    details: { pinned },
  });
  return updated;
}
