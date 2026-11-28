import type { ActorContext } from "../../../shared/actor";
import { assertCanManageInvitations, normalizeInvitationStatus } from "../policy";
import type { InvitationRecord } from "../ports";
import type { AuthDeps } from "./types";

export async function listInvitations(
  deps: AuthDeps,
  actor: ActorContext,
): Promise<readonly InvitationRecord[]> {
  const organizationId = assertCanManageInvitations(actor);
  const invitations = await deps.auth.listInvitations(organizationId);
  return invitations.map((invitation) =>
    normalizeInvitationStatus(invitation, deps.clock.now()),
  );
}
