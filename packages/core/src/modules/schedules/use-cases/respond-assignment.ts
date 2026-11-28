import { notFoundError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import { assertCanRespond } from "../policy";
import { respondSchema } from "../schemas";
import type { ScheduleDeps } from "./types";
import { assertScheduleModule } from "./access";

export async function respondAssignment(deps: ScheduleDeps, actor: ActorContext, input: unknown) {
  const organizationId = await assertScheduleModule(deps, actor);
  const parsed = respondSchema.parse(input);
  const assignment = await deps.schedules.findAssignment(organizationId, parsed.assignmentId);
  if (!assignment) throw notFoundError("Assignment");
  assertCanRespond(actor, assignment);
  const response = await deps.schedules.saveResponse(organizationId, parsed);
  await deps.audit.record({
    action: "schedules.response_saved",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "assignment",
    targetId: assignment.id,
    summary: `Assignment ${parsed.status}.`,
    organizationId,
  });
  return response;
}
