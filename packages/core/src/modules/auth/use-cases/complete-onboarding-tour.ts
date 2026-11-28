import type { ActorContext } from "../../../shared/actor";
import type { AuthDeps } from "./types";

export async function completeOnboardingTour(
  deps: AuthDeps,
  actor: ActorContext,
): Promise<{ tourCompleted: true }> {
  await deps.auth.setTourCompleted(actor.userId);
  await deps.audit.record({
    action: "onboarding.tour_completed",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "user",
    targetId: actor.userId,
    summary: "Onboarding tour completed.",
  });
  return { tourCompleted: true };
}
