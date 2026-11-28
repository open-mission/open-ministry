import { notFoundError } from "../../../shared/errors";
import { assertCanImpersonate, type PlatformActor } from "../policy";
import type { PlatformDeps } from "./types";

export interface ImpersonationCookie {
  readonly name: string;
  readonly value: string;
  readonly httpOnly: true;
  readonly secure: true;
  readonly sameSite: "Lax";
  readonly path: "/";
  readonly expires: Date;
}

export interface ImpersonationResult {
  readonly targetUserId: string;
  readonly expiresAt: Date;
  readonly activeOrganizationId: string | null;
  /** For the host to serialize as a cookie — never include in a JSON body. */
  readonly sessionCookie: ImpersonationCookie | null;
}

/** Audited impersonation: no nested sessions, no self/operator targets, no token in JSON. */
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
    expiresAt: session.expiresAt,
    activeOrganizationId: actor.organizationId,
    sessionCookie:
      session.cookieManagedByHost || !session.sessionToken
        ? null
        : {
            name: "better-auth.session_token",
            value: session.sessionToken,
            httpOnly: true,
            secure: true,
            sameSite: "Lax",
            path: "/",
            expires: session.expiresAt,
          },
  };
}
