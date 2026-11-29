import { isImpersonating, isOrganizationAdmin, requireOrganizationId, type ActorContext } from "../../shared/actor";
import { forbiddenError, impersonationActiveError } from "../../shared/errors";
import type { InvitationRecord } from "./ports";

export const INVITATION_TTL_DAYS = 7;

export function canInvite(actor: ActorContext): boolean {
  return isOrganizationAdmin(actor) && !isImpersonating(actor);
}

export function assertCanInvite(actor: ActorContext): string {
  requireOrganizationId(actor);
  if (isImpersonating(actor)) throw impersonationActiveError();
  if (!isOrganizationAdmin(actor)) throw forbiddenError("Only church administrators can invite members.");
  return actor.organizationId as string;
}

export function assertCanManageInvitations(actor: ActorContext): string {
  return assertCanInvite(actor);
}

/** Fail-closed check mirroring the invitation acceptance page rules. */
export function assertInvitationAcceptable(
  invitation: InvitationRecord,
  email: string,
  now: Date,
  isAlreadyMember: boolean,
): void {
  if (invitation.email.toLowerCase() !== email.toLowerCase()) {
    throw forbiddenError("This invitation was sent to a different email address.");
  }
  if (invitation.status !== "pending") {
    throw forbiddenError(`Invitation is ${invitation.status}.`);
  }
  if (invitation.expiresAt.getTime() <= now.getTime()) {
    throw forbiddenError("Invitation has expired.");
  }
  if (isAlreadyMember) {
    throw forbiddenError("You are already a member of this organization.");
  }
}

export const isInvitationExpired = (invitation: InvitationRecord, now: Date): boolean =>
  invitation.status === "pending" && invitation.expiresAt.getTime() <= now.getTime();

export function normalizeInvitationStatus(invitation: InvitationRecord, now: Date): InvitationRecord {
  return isInvitationExpired(invitation, now) ? { ...invitation, status: "expired" } : invitation;
}
