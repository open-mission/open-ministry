import { forbiddenError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import type { AuthDeps } from "./types";

export async function switchOrganization(
  deps: AuthDeps,
  actor: ActorContext,
  organizationId: string,
): Promise<{ organizationId: string }> {
  const memberships = await deps.auth.listMemberships(actor.userId);
  const membership = memberships.find((item) => item.organizationId === organizationId);
  if (!membership) throw forbiddenError("You are not a member of this organization.");
  await deps.auth.setActiveOrganizationId(actor.userId, organizationId);
  await deps.audit.record({
    action: "auth.context_switched",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "organization",
    targetId: organizationId,
    summary: `Active organization switched to ${membership.organizationName}.`,
    organizationId,
  });
  return { organizationId };
}
