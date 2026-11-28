import { notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanManagePlan } from "../policy";
import { planItemSchema, reorderSchema } from "../schemas";
import type { PlanDeps } from "./types";

async function managedEvent(deps: PlanDeps, actor: ActorContext, eventId: string) {
  const organizationId = requireOrganizationId(actor);
  const event = await deps.events.findById(organizationId, eventId);
  if (!event) throw notFoundError("Event");
  await assertCanManagePlan(deps.permissions, actor, event);
  return organizationId;
}

export async function createPlanItem(deps: PlanDeps, actor: ActorContext, eventId: string, input: unknown) {
  const organizationId = await managedEvent(deps, actor, eventId);
  return deps.plans.createItem(organizationId, eventId, planItemSchema.parse(input));
}

export async function updatePlanItem(deps: PlanDeps, actor: ActorContext, itemId: string, input: unknown) {
  const organizationId = requireOrganizationId(actor);
  const item = await deps.plans.findItem(organizationId, itemId);
  if (!item) throw notFoundError("Plan item");
  await managedEvent(deps, actor, item.eventId);
  const patch = planItemSchema.partial().parse(input);
  return deps.plans.updateItem(organizationId, itemId, patch);
}

export async function deletePlanItem(deps: PlanDeps, actor: ActorContext, itemId: string) {
  const organizationId = requireOrganizationId(actor);
  const item = await deps.plans.findItem(organizationId, itemId);
  if (!item) throw notFoundError("Plan item");
  await managedEvent(deps, actor, item.eventId);
  await deps.plans.removeItem(organizationId, itemId);
  return { id: itemId };
}

export async function reorderPlanItems(deps: PlanDeps, actor: ActorContext, eventId: string, input: unknown) {
  const organizationId = await managedEvent(deps, actor, eventId);
  const { orderedIds } = reorderSchema.parse(input);
  await deps.plans.reorder(organizationId, eventId, orderedIds);
  return { eventId, orderedIds };
}
