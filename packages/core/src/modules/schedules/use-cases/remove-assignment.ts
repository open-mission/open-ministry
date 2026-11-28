import { notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanAssign } from "../policy";
import type { ScheduleDeps } from "./types";

export async function removeAssignment(deps: ScheduleDeps, actor: ActorContext, assignmentId: string) {
  const organizationId = requireOrganizationId(actor);
  const assignment = await deps.schedules.findAssignment(organizationId, assignmentId);
  if (!assignment) throw notFoundError("Assignment");
  assertCanAssign(actor, assignment.departmentId);
  await deps.schedules.remove(organizationId, assignmentId);
  return { id: assignmentId };
}
