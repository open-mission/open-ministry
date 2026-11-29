import type { ActorContext } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { onboardingProfileSchema, type OnboardingProfileInput } from "../schemas";
import type { AuthDeps } from "./types";

export async function saveOnboardingProfile(
  deps: AuthDeps,
  actor: ActorContext,
  input: OnboardingProfileInput,
): Promise<{ saved: true }> {
  const parsed = onboardingProfileSchema.safeParse(input);
  if (!parsed.success) {
    throw validationError("Invalid onboarding profile.", {
      issues: parsed.error.issues.map((issue) => ({ path: issue.path, message: issue.message })),
    });
  }
  const profile = parsed.data;
  await deps.auth.saveProfile(actor.userId, profile);
  await deps.audit.record({
    action: "onboarding.profile_saved",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "user",
    targetId: actor.userId,
    summary: "Onboarding profile information saved.",
  });
  return { saved: true };
}
