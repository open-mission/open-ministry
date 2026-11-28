import { notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { computePlanTimes } from "../time";
import type { PlanDeps } from "./types";

export async function getPlan(deps: PlanDeps, actor: ActorContext, eventId: string) {
  const organizationId = requireOrganizationId(actor);
  const event = await deps.events.findById(organizationId, eventId);
  if (!event) throw notFoundError("Event");
  const items = await deps.plans.listItems(organizationId, eventId);
  return { eventId, startsAt: event.startsAt, items: computePlanTimes(event.startsAt, items) };
}
