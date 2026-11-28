import { requireNotImpersonating, type ActorContext } from "../../../shared/actor";
import { assertAnnouncementsModule } from "../policy";
import type { CommunicationDeps } from "./types";

export async function markAllNotificationsRead(deps: CommunicationDeps, actor: ActorContext) {
  const organizationId = await assertAnnouncementsModule(deps, actor);
  requireNotImpersonating(actor);
  const updated = await deps.communication.markAllRead(organizationId, actor.userId);
  return { updated };
}
