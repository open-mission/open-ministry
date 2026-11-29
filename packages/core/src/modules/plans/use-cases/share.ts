import { notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanManagePlan } from "../policy";
import { shareSchema } from "../schemas";
import type { PlanDeps } from "./types";

export async function toggleShare(deps: PlanDeps, actor: ActorContext, eventId: string, input: unknown) {
  const organizationId = requireOrganizationId(actor);
  const event = await deps.events.findById(organizationId, eventId);
  if (!event) throw notFoundError("Event");
  await assertCanManagePlan(deps.permissions, actor, event);
  const parsed = shareSchema.parse(input ?? {});
  return deps.plans.setShare(organizationId, eventId, {
    ...parsed,
    token: event.publicShareToken,
    updatedAt: event.publicShareUpdatedAt,
  });
}

/** Public route: token only; the adapter rejects disabled/expired shares and returns liturgical fields only. */
export async function getPublicPlan(deps: PlanDeps, token: string) {
  if (!token || token.length < 16) throw notFoundError("Shared plan");
  const plan = await deps.plans.findPublicPlan(token, deps.clock.now());
  if (!plan) throw notFoundError("Shared plan");
  return plan;
}

export async function requestPlanPdf(deps: PlanDeps, actor: ActorContext, eventId: string) {
  const organizationId = requireOrganizationId(actor);
  const event = await deps.events.findById(organizationId, eventId);
  if (!event) throw notFoundError("Event");
  await assertCanManagePlan(deps.permissions, actor, event);
  return deps.pdfJobs.enqueuePlanPdf({ eventId, organizationId });
}
