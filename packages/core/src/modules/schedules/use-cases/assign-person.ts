import { conflictError, notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanAssign } from "../policy";
import { assignSchema } from "../schemas";
import type { ScheduleDeps } from "./types";

function periodForHour(hour: number): "morning" | "afternoon" | "evening" {
  return hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
}

export async function assignPerson(deps: ScheduleDeps, actor: ActorContext, input: unknown) {
  const organizationId = requireOrganizationId(actor);
  const parsed = assignSchema.parse(input);
  assertCanAssign(actor, parsed.departmentId);
  const event = await deps.events.findById(organizationId, parsed.eventId);
  if (!event) throw notFoundError("Event");
  const dateKey = event.startsAt.toISOString().slice(0, 10);
  const blocks = await deps.availability.listUnavailability(organizationId, parsed.personId);
  const conflict = blocks.find(
    (block) =>
      block.date === dateKey &&
      (block.allDay || block.periods.includes(periodForHour(event.startsAt.getHours()))),
  );
  if (conflict) throw conflictError("Volunteer is unavailable for this event.");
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
