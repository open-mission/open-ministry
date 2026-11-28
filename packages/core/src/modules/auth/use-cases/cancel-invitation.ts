import { conflictError, notFoundError, tenantMismatchError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import { assertCanManageInvitations, isInvitationExpired } from "../policy";
import type { AuthDeps } from "./types";

export async function cancelInvitation(
  deps: AuthDeps,
  actor: ActorContext,
  invitationId: string,
): Promise<{ id: string }> {
  const organizationId = assertCanManageInvitations(actor);
  const invitation = await deps.auth.findInvitation(invitationId);
  if (!invitation) throw notFoundError("Invitation");
  if (invitation.organizationId !== organizationId) throw tenantMismatchError();
  if (invitation.status !== "pending" || isInvitationExpired(invitation, deps.clock.now())) {
    throw conflictError("Only pending invitations can be canceled.");
  }
  await deps.auth.updateInvitation(invitationId, { status: "canceled" });
  await deps.audit.record({
    action: "invitation.canceled",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "invitation",
    targetId: invitationId,
    summary: `Canceled invitation for ${invitation.email}.`,
    organizationId,
  });
  return { id: invitationId };
}
