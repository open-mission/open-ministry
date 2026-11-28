import { notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanManagePlan } from "../policy";
import { importPlanSchema } from "../schemas";
import type { PlanDeps } from "./types";

export async function exportPlan(deps: PlanDeps, actor: ActorContext, eventId: string) {
  const organizationId = requireOrganizationId(actor);
  const event = await deps.events.findById(organizationId, eventId);
  if (!event) throw notFoundError("Event");
  const items = await deps.plans.listItems(organizationId, eventId);
  return {
    openMinistryPlanVersion: 1,
    title: event.title,
    exportedAt: deps.clock.now().toISOString(),
    itemsCount: items.length,
    items: items.map((item, index) => ({ ...item, order: index })),
  };
}

export async function importPlan(
  deps: PlanDeps,
  actor: ActorContext,
  eventId: string,
  input: unknown,
) {
  const organizationId = requireOrganizationId(actor);
  const event = await deps.events.findById(organizationId, eventId);
  if (!event) throw notFoundError("Event");
  await assertCanManagePlan(deps.permissions, actor, event);
  const parsed = importPlanSchema.parse(input);
  const sanitized = parsed.items
    .filter((item) => item.title.trim().length > 0)
    .map((item, index) => ({
      ...item,
      order: index,
      durationSeconds: Math.max(0, Math.round(item.durationSeconds)),
      personId: null,
      songId: null,
      sectionId: null,
    }));
  await deps.plans.replaceAll(organizationId, eventId, sanitized);
  return { eventId, imported: sanitized.length };
}
