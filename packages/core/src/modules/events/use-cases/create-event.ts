import { eventSchema } from "../schemas";
import { assertCanCreateEvent, assertEventModule } from "../policy";
import type { EventDeps } from "./types";
import type { ActorContext } from "../../../shared/actor";

export async function createEvent(deps: EventDeps, actor: ActorContext, input: unknown) {
  const organizationId = await assertEventModule(deps.permissions, actor);
  const parsed = eventSchema.parse(input);
  assertCanCreateEvent(actor, parsed.departmentIds);
  const event = await deps.events.create(organizationId, parsed);
  await deps.audit.record({
    action: "events.created",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "event",
    targetId: event.id,
    summary: `Created event ${event.title}.`,
    organizationId,
  });
  return event;
}
