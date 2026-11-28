import { conflictError, forbiddenError, notFoundError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import { assertCanAssign } from "../policy";
import { answerSubstitutionSchema, substitutionSchema } from "../schemas";
import type { ScheduleDeps } from "./types";
import { assertScheduleModule } from "./access";
import { assertPersonAvailable } from "./conflict";

export async function requestSubstitution(deps: ScheduleDeps, actor: ActorContext, input: unknown) {
  const organizationId = await assertScheduleModule(deps, actor);
  const parsed = substitutionSchema.parse(input);
  const assignment = await deps.schedules.findAssignment(organizationId, parsed.assignmentId);
  if (!assignment) throw notFoundError("Assignment");
  const isOwner = actor.personId === assignment.personId;
  if (
    !isOwner &&
    !actor.ledDepartmentIds.includes(assignment.departmentId) &&
    actor.role !== "owner" &&
    actor.role !== "admin"
  ) {
    throw forbiddenError("You cannot request a substitution for this assignment.");
  }
  const request = await deps.schedules.createSubstitution(organizationId, parsed, actor.userId);
  await deps.audit.record({
    action: "schedules.substitution_requested",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "assignment",
    targetId: assignment.id,
    summary: "Substitution requested.",
    organizationId,
  });
  return request;
}

export async function answerSubstitution(deps: ScheduleDeps, actor: ActorContext, input: unknown) {
  const organizationId = await assertScheduleModule(deps, actor);
  const parsed = answerSubstitutionSchema.parse(input);
  const request = await deps.schedules.findSubstitution(organizationId, parsed.requestId);
  if (!request) throw notFoundError("Substitution request");
  if (request.status !== "pending") {
    throw conflictError("This substitution request has already been answered.");
  }
  const assignment = await deps.schedules.findAssignment(organizationId, request.assignmentId);
  if (!assignment) throw notFoundError("Assignment");
  assertCanAssign(actor, assignment.departmentId);
  const event = await deps.events.findById(organizationId, assignment.eventId);
  if (!event) throw notFoundError("Event");

  if (parsed.status === "accepted" && request.candidatePersonId) {
    await assertPersonAvailable(deps, organizationId, request.candidatePersonId, event);
  }
  const answered = await deps.schedules.answerSubstitution(organizationId, parsed);
  if (parsed.status === "accepted" && request.candidatePersonId) {
    await deps.schedules.remove(organizationId, assignment.id);
    await deps.schedules.assign(organizationId, {
      eventId: assignment.eventId,
      departmentId: assignment.departmentId,
      functionId: assignment.functionId,
      personId: request.candidatePersonId,
    });
  }
  return answered;
}
