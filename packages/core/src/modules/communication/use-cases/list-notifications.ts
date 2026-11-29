import type { ActorContext } from "../../../shared/actor";
import { parsePagination } from "../../../shared/pagination";
import { assertAnnouncementsModule } from "../policy";
import { listNotificationsSchema } from "../schemas";
import type { CommunicationDeps } from "./types";

export async function listNotifications(deps: CommunicationDeps, actor: ActorContext, input?: unknown) {
  const organizationId = await assertAnnouncementsModule(deps, actor);
  const parsed = listNotificationsSchema.parse(input ?? {});
  const page = parsePagination(parsed);
  return deps.communication.listNotifications(organizationId, {
    recipientUserId: actor.userId,
    unreadOnly: parsed.unreadOnly,
    ...page,
  });
}
