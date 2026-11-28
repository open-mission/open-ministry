import { notFoundError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import { assertCanManageEvent, assertEventModule } from "../policy";
import type { EventDeps } from "./types";

export async function deleteEvent(
  deps: EventDeps,
  actor: ActorContext,
  eventId: string,
  scope: "single" | "series",
) {
  const organizationId = await assertEventModule(deps.permissions, actor);
  const current = await deps.events.findById(organizationId, eventId);
  if (!current) throw notFoundError("Event");
  assertCanManageEvent(actor, current);
  if (scope === "series" && current.seriesId) {
    await deps.events.removeSeries(organizationId, current.seriesId);
  } else {
    await deps.events.remove(organizationId, eventId);
  }
  await deps.audit.record({
    action: "events.deleted",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "event",
    targetId: eventId,
    summary: `Deleted event ${current.title} (${scope}).`,
    organizationId,
    metadata: { scope },
  });
  return { id: eventId, scope };
}
