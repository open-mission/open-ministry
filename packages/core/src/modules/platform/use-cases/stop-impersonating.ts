import { forbiddenError } from "../../../shared/errors";
import { isImpersonating, type ActorContext } from "../../../shared/actor";
import type { PlatformDeps } from "./types";

export async function stopImpersonating(deps: PlatformDeps, actor: ActorContext) {
  if (!isImpersonating(actor)) throw forbiddenError("No impersonation session is active.");
  await deps.impersonation.stop(actor.userId);
  await deps.audit.record({
    action: "platform.impersonation_stopped",
    actorUserId: actor.impersonatorId ?? actor.userId,
    actorEmail: actor.email,
    targetType: "user",
    targetId: actor.userId,
    summary: "Impersonation session stopped.",
  });
  return { stopped: true };
}
