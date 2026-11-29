import { notFoundError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import { assertCanViewTask, assertTaskModule } from "../policy";
import type { TaskDeps } from "./types";

export async function getTask(deps: TaskDeps, actor: ActorContext, taskId: string) {
  const organizationId = await assertTaskModule(deps, actor);
  const task = await deps.tasks.findById(organizationId, taskId);
  if (!task) throw notFoundError("Task");
  assertCanViewTask(actor, task);
  return task;
}
