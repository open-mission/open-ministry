import { forbiddenError } from "../../../shared/errors";
import { isImpersonating, type ActorContext } from "../../../shared/actor";
import type { PlatformDeps } from "./types";

export async function stopImpersonating(deps: PlatformDeps, actor: ActorContext) {
  if (!isImpersonating(actor)) throw forbiddenError("No impersonation session is active.");
  const operatorId = actor.impersonatorId as string;
  const operator = await deps.platform.findUser(operatorId);
  await deps.impersonation.stop(operatorId);
  await deps.audit.record({
    action: "platform.impersonation_stopped",
    actorUserId: operatorId,
    actorEmail: operator?.email ?? null,
    targetType: "user",
    targetId: actor.userId,
    summary: `Impersonation of ${actor.email ?? actor.userId} stopped by ${operator?.email ?? operatorId}.`,
  });
  return { stopped: true };
}
