import { notFoundError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import { assertCanAssign } from "../policy";
import type { ScheduleDeps } from "./types";
import { assertScheduleModule } from "./access";

export async function removeAssignment(deps: ScheduleDeps, actor: ActorContext, assignmentId: string) {
  const organizationId = await assertScheduleModule(deps, actor);
  const assignment = await deps.schedules.findAssignment(organizationId, assignmentId);
  if (!assignment) throw notFoundError("Assignment");
  assertCanAssign(actor, assignment.departmentId);
  await deps.schedules.remove(organizationId, assignmentId);
  return { id: assignmentId };
}
