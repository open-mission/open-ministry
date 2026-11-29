import type { ActorContext } from "../../../shared/actor";
import { notFoundError, validationError } from "../../../shared/errors";
import { assertAnnouncementsModule, assertCanRetryDelivery } from "../policy";
import { retryDeliverySchema } from "../schemas";
import { errorMessage, sendChannel } from "./channels";
import type { CommunicationDeps } from "./types";

export async function retryDelivery(
  deps: CommunicationDeps,
  actor: ActorContext,
  input: unknown,
) {
  const organizationId = await assertAnnouncementsModule(deps, actor);
  assertCanRetryDelivery(actor);
  const { deliveryId } = retryDeliverySchema.parse(
    typeof input === "string" ? { deliveryId: input } : input,
  );
  const log = await deps.communication.findDeliveryLog(organizationId, deliveryId);
  if (!log) throw notFoundError("Delivery log");
  if (log.channel !== "whatsapp") {
    throw validationError("Only WhatsApp deliveries can be retried through this endpoint.");
  }
  const announcement = await deps.communication.findAnnouncement(organizationId, log.announcementId);
  const recipients = announcement
    ? await deps.communication.resolveRecipients(organizationId, {
        target: announcement.target,
        departmentId: announcement.departmentId,
        personId: announcement.personId,
      })
    : [];
  const recipientUserIds = [...new Set(recipients.map((recipient) => recipient.userId))];
  try {
    await sendChannel(deps, log.channel, {
      organizationId,
      recipientUserIds,
      title: announcement?.title ?? "",
      body: announcement?.body ?? "",
    });
    return await deps.communication.updateDeliveryLog(organizationId, deliveryId, {
      status: "sent",
      error: null,
      attempts: log.attempts + 1,
    });
  } catch (error) {
    return await deps.communication.updateDeliveryLog(organizationId, deliveryId, {
      status: "failed",
      error: errorMessage(error),
      attempts: log.attempts + 1,
    });
  }
}
