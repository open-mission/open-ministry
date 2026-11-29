import { notFoundError } from "../../../shared/errors";
import { requireVerifiedEmail, type ActorContext } from "../../../shared/actor";
import { assertInvitationAcceptable } from "../policy";
import { roleFromInvitation } from "../repository";
import type { AuthDeps } from "./types";

export interface AcceptedInvitation {
  readonly organizationId: string;
  readonly role: "member" | "admin";
}

/** The recipient is never taken from the request body — only from the verified session. */
export async function acceptInvitation(
  deps: AuthDeps,
  actor: ActorContext,
  invitationId: string,
): Promise<AcceptedInvitation> {
  const email = requireVerifiedEmail(actor);
  const invitation = await deps.auth.findInvitation(invitationId);
  if (!invitation) throw notFoundError("Invitation");
  const memberships = await deps.auth.listMemberships(actor.userId);
  const isAlreadyMember = memberships.some(
    (item) => item.organizationId === invitation.organizationId,
  );
  assertInvitationAcceptable(invitation, email, deps.clock.now(), isAlreadyMember);

  await deps.auth.addMembership({
    organizationId: invitation.organizationId,
    organizationName: invitation.organizationName,
    userId: actor.userId,
    role: roleFromInvitation(invitation.role),
  });
  await deps.auth.setActiveOrganizationId(actor.userId, invitation.organizationId);
  await deps.auth.updateInvitation(invitation.id, { status: "accepted" });
  await deps.audit.record({
    action: "invitation.accepted",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "invitation",
    targetId: invitation.id,
    summary: `Joined ${invitation.organizationName} as ${invitation.role}.`,
    organizationId: invitation.organizationId,
  });
  return { organizationId: invitation.organizationId, role: invitation.role };
}
