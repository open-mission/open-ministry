import { notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertModuleEnabled } from "../../permissions/policy";
import type { EventDeps } from "./types";

export async function getEvent(deps: EventDeps, actor: ActorContext, eventId: string) {
  const organizationId = requireOrganizationId(actor);
  await assertModuleEnabled(deps.permissions, actor, "agenda");
  const event = await deps.events.findById(organizationId, eventId);
  if (!event) throw notFoundError("Event");
  return event;
}
