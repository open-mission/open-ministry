import { notFoundError } from "../../../shared/errors";
import { assertCanImpersonate, type PlatformActor } from "../policy";
import type { PlatformDeps } from "./types";

export interface ImpersonationResult {
  readonly targetUserId: string;
  readonly sessionToken: string;
  readonly expiresAt: Date;
  readonly activeOrganizationId: string | null;
}

/** Audited impersonation: no nested sessions, no self-impersonation, no operator targets. */
export async function impersonateMember(
  deps: PlatformDeps,
  actor: PlatformActor,
  targetUserId: string,
): Promise<ImpersonationResult> {
  const target = await deps.platform.findUser(targetUserId);
  if (!target) throw notFoundError("User");
  const isMemberOfActiveOrganization = Boolean(
    actor.organizationId && target.organizationIds.includes(actor.organizationId),
  );
  assertCanImpersonate({ actor, target, isMemberOfActiveOrganization });

  const session = await deps.impersonation.start({
    actorUserId: actor.userId,
    targetUserId,
    activeOrganizationId: actor.organizationId,
  });
  await deps.audit.record({
    action: "platform.impersonation_started",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "user",
    targetId: targetUserId,
    summary: `${actor.email} impersonated ${target.email}.`,
    organizationId: actor.organizationId ?? undefined,
    metadata: { targetEmail: target.email, targetUserId, activeOrganizationId: actor.organizationId },
  });
  return {
    targetUserId,
    sessionToken: session.sessionToken,
    expiresAt: session.expiresAt,
    activeOrganizationId: actor.organizationId,
  };
}
