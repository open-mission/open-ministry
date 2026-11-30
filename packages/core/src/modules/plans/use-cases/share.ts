import { notFoundError, rateLimitedError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertModuleEnabled } from "../../permissions/policy";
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
export async function getPublicPlan(deps: PlanDeps, token: string, clientIp = "unknown") {
  const decision = await deps.rateLimiter.check(`share-plan:${clientIp}`, 60, 60);
  if (!decision.allowed) throw rateLimitedError(decision.retryAfterSeconds);
  if (!token || token.length < 16) throw notFoundError("Shared plan");
  const plan = await deps.plans.findPublicPlan(token, deps.clock.now());
  if (!plan) throw notFoundError("Shared plan");
  return plan;
}

export async function getAuthenticatedPlanPdf(deps: PlanDeps, actor: ActorContext, eventId: string) {
  const organizationId = await assertModuleEnabled(deps.permissions, actor, "schedules");
  const event = await deps.events.findById(organizationId, eventId);
  if (!event) throw notFoundError("Event");
  const doc = await deps.planPdf.renderForEvent(organizationId, eventId);
  if (!doc) throw notFoundError("Plan");
  return doc;
}

export async function getPublicPlanPdf(deps: PlanDeps, token: string, clientIp: string) {
  const decision = await deps.rateLimiter.check(`share-plan-pdf:${clientIp}`, 20, 60);
  if (!decision.allowed) throw rateLimitedError(decision.retryAfterSeconds);
  if (!token || token.length < 16) throw notFoundError("Shared plan");
  const doc = await deps.planPdf.renderForShareToken(token, deps.clock.now());
  if (!doc) throw notFoundError("Shared plan");
  return doc;
}

export async function requestPlanPdf(deps: PlanDeps, actor: ActorContext, eventId: string) {
  const organizationId = requireOrganizationId(actor);
  const event = await deps.events.findById(organizationId, eventId);
  if (!event) throw notFoundError("Event");
  await assertCanManagePlan(deps.permissions, actor, event);
  return deps.pdfJobs.enqueuePlanPdf({ eventId, organizationId });
}
