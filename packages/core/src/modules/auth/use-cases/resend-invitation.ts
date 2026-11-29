import { assertCanManageInvitations, INVITATION_TTL_DAYS } from "../policy";
import type { AuthDeps } from "./types";
import { conflictError, notFoundError, tenantMismatchError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Cancel + recreate the invitation window, keeping the 7-day TTL and an audit trail. */
export async function resendInvitation(
  deps: AuthDeps,
  actor: ActorContext,
  invitationId: string,
): Promise<{ id: string; expiresAt: Date }> {
  const organizationId = assertCanManageInvitations(actor);
  const invitation = await deps.auth.findInvitation(invitationId);
  if (!invitation) throw notFoundError("Invitation");
  if (!organizationId || invitation.organizationId !== organizationId) throw tenantMismatchError();
  if (invitation.status === "accepted" || invitation.status === "canceled") {
    throw conflictError("This invitation can no longer be resent.");
  }
  await deps.auth.updateInvitation(invitationId, { status: "canceled" });
  const expiresAt = new Date(deps.clock.now().getTime() + INVITATION_TTL_DAYS * DAY_MS);
  const recreated = await deps.auth.createInvitation({
    organizationId,
    email: invitation.email,
    role: invitation.role,
    inviterId: actor.userId,
    expiresAt,
  });
  await deps.audit.record({
    action: "invitation.resent",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "invitation",
    targetId: recreated.id,
    summary: `Resent invitation for ${invitation.email}.`,
    organizationId,
  });
  return { id: recreated.id, expiresAt };
}
