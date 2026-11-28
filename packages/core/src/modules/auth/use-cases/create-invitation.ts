import { conflictError } from "../../../shared/errors";
import { assertCanInvite, INVITATION_TTL_DAYS } from "../policy";
import type { InvitationRecord } from "../ports";
import type { CreateInvitationInput } from "../schemas";
import type { ActorContext } from "../../../shared/actor";
import type { AuthDeps } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

export async function createInvitation(
  deps: AuthDeps,
  actor: ActorContext,
  input: CreateInvitationInput,
): Promise<InvitationRecord> {
  const organizationId = assertCanInvite(actor);
  if (input.organizationId !== organizationId) {
    throw conflictError("Invitation organization must match the active organization.");
  }
  const memberships = await deps.auth.listMemberships(actor.userId);
  if (!memberships.some((item) => item.organizationId === organizationId)) {
    throw conflictError("You are not a member of the active organization.");
  }
  const existing = await deps.auth.listInvitations(organizationId);
  if (existing.some((item) => item.email === input.email && item.status === "pending")) {
    throw conflictError("A pending invitation already exists for this email.");
  }
  const expiresAt = new Date(deps.clock.now().getTime() + INVITATION_TTL_DAYS * DAY_MS);
  const invitation = await deps.auth.createInvitation({
    ...input,
    email: input.email.toLowerCase(),
    inviterId: actor.userId,
    expiresAt,
  });
  await deps.audit.record({
    action: "invitation.created",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "invitation",
    targetId: invitation.id,
    summary: `Invited ${invitation.email} as ${invitation.role}.`,
    organizationId,
    metadata: { role: invitation.role, expiresAt: expiresAt.toISOString() },
  });
  return invitation;
}
