import { notFoundError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import { assertCanAssign } from "../policy";
import { assignSchema } from "../schemas";
import type { ScheduleDeps } from "./types";
import { assertPersonAvailable } from "./conflict";
import { assertScheduleModule } from "./access";

export async function assignPerson(deps: ScheduleDeps, actor: ActorContext, input: unknown) {
  const organizationId = await assertScheduleModule(deps, actor);
  const parsed = assignSchema.parse(input);
  assertCanAssign(actor, parsed.departmentId);
  const event = await deps.events.findById(organizationId, parsed.eventId);
  if (!event) throw notFoundError("Event");
  await assertPersonAvailable(deps, organizationId, parsed.personId, event);
  const assignment = await deps.schedules.assign(organizationId, parsed);
  await deps.audit.record({
    action: "schedules.assigned",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "assignment",
    targetId: assignment.id,
    summary: `Assigned volunteer to ${event.title}.`,
    organizationId,
  });
  return assignment;
}
