import type { ActorContext } from "../../../shared/actor";
import { assertAnnouncementsModule } from "../policy";
import type { CommunicationDeps } from "./types";

export async function getUnreadCount(deps: CommunicationDeps, actor: ActorContext) {
  const organizationId = await assertAnnouncementsModule(deps, actor);
  const count = await deps.communication.countUnread(organizationId, actor.userId);
  return { count };
}
