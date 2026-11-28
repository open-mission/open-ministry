import { notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import type { EventDeps } from "./types";

export async function getEvent(deps: EventDeps, actor: ActorContext, eventId: string) {
  const organizationId = requireOrganizationId(actor);
  const event = await deps.events.findById(organizationId, eventId);
  if (!event) throw notFoundError("Event");
  return event;
}
