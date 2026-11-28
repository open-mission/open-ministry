import { forbiddenError, notFoundError } from "../../../shared/errors";
import { isOrganizationAdmin, requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanManageRehearsal, assertRehearsalsEnabled } from "../policy";
import { attendanceSchema } from "../schemas";
import type { RehearsalDeps } from "./types";

export async function listAttendance(deps: RehearsalDeps, actor: ActorContext, eventId: string) {
  const organizationId = requireOrganizationId(actor);
  const event = await deps.events.findById(organizationId, eventId);
  if (!event || event.kind !== "rehearsal") throw notFoundError("Rehearsal");
  const departmentId = event.departmentIds[0];
  if (!departmentId) throw notFoundError("Rehearsal");
  await assertRehearsalsEnabled(deps, actor, departmentId);
  if (
    !isOrganizationAdmin(actor) &&
    !actor.ledDepartmentIds.includes(departmentId) &&
    !(actor.personId && (await deps.departments.findMember(organizationId, departmentId, actor.personId)))
  ) {
    throw forbiddenError("You are not a member of this rehearsal's department.");
  }
  return deps.attendance.list(organizationId, eventId);
}

export async function markAttendance(
  deps: RehearsalDeps,
  actor: ActorContext,
  eventId: string,
  input: unknown,
) {
  const organizationId = requireOrganizationId(actor);
  const event = await deps.events.findById(organizationId, eventId);
  if (!event || event.kind !== "rehearsal") throw notFoundError("Rehearsal");
  const departmentId = event.departmentIds[0];
  if (!departmentId) throw notFoundError("Rehearsal");
  await assertRehearsalsEnabled(deps, actor, departmentId);
  assertCanManageRehearsal(actor, departmentId);
  const parsed = attendanceSchema.parse(input);
  return deps.attendance.save(organizationId, eventId, parsed, actor.userId);
}
