import { notFoundError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import { updateEventSchema } from "../schemas";
import { assertCanCreateEvent, assertCanManageEvent, assertEventModule } from "../policy";
import type { EventDeps } from "./types";

/** scope=single marks an override; scope=series updates all non-override occurrences. */
export async function updateEvent(
  deps: EventDeps,
  actor: ActorContext,
  eventId: string,
  input: unknown,
) {
  const organizationId = await assertEventModule(deps.permissions, actor);
  const current = await deps.events.findById(organizationId, eventId);
  if (!current) throw notFoundError("Event");
  assertCanManageEvent(actor, current);
  const parsed = updateEventSchema.parse(input);
  const { scope, ...patch } = parsed;
  if (patch.departmentIds) assertCanCreateEvent(actor, patch.departmentIds);
  if (scope === "series" && current.seriesId) {
    await deps.events.updateSeries(organizationId, current.seriesId, patch);
  } else {
    await deps.events.update(organizationId, eventId, patch);
    if (current.seriesId) await deps.events.markOverride(organizationId, eventId);
  }
  await deps.audit.record({
    action: "events.updated",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "event",
    targetId: eventId,
    summary: `Updated event ${current.title} (${scope}).`,
    organizationId,
    metadata: { scope },
  });
  return { id: eventId, scope };
}
