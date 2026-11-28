import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import type { UserPreferencesInput } from "../schemas";
import type { OrganizationDeps } from "./types";

export async function updateUserPreferences(
  deps: OrganizationDeps,
  actor: ActorContext,
  input: UserPreferencesInput,
): Promise<UserPreferencesInput> {
  requireOrganizationId(actor);
  await deps.organizations.setUserPreferences(actor.userId, input);
  await deps.audit.record({
    action: "user.preferences_updated",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "user",
    targetId: actor.userId,
    summary: "User preferences updated.",
    metadata: { theme: input.theme, locale: input.locale },
  });
  return input;
}
