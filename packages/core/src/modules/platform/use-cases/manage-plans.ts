import type { PlatformActor } from "../policy";
import { assertPlatformAccess } from "../policy";
import type { UpdatePlanInput } from "../schemas";
import type { PlatformDeps } from "./types";

export async function listPlans(deps: PlatformDeps, actor: PlatformActor) {
  assertPlatformAccess(actor, "manage-plans");
  return deps.platform.listPlans();
}

export async function updateOrganizationPlan(
  deps: PlatformDeps,
  actor: PlatformActor,
  input: UpdatePlanInput,
) {
  assertPlatformAccess(actor, "manage-plans");
  const updated = await deps.platform.updateOrganizationPlan(input);
  await deps.audit.record({
    action: "plan.saved",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "organization",
    targetId: input.organizationId,
    summary: `Plan changed to ${input.planId}.`,
    metadata: { planId: input.planId },
  });
  return updated;
}
