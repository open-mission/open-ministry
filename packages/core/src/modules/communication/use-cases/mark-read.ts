import { requireNotImpersonating, type ActorContext } from "../../../shared/actor";
import { assertAnnouncementsModule } from "../policy";
import { markReadSchema } from "../schemas";
import type { CommunicationDeps } from "./types";

export async function markNotificationRead(
  deps: CommunicationDeps,
  actor: ActorContext,
  input: unknown,
) {
  const organizationId = await assertAnnouncementsModule(deps, actor);
  requireNotImpersonating(actor);
  const { notificationId } = markReadSchema.parse(
    typeof input === "string" ? { notificationId: input } : input,
  );
  return deps.communication.markRead(organizationId, notificationId, actor.userId);
}
