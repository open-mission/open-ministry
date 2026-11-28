import type { ActorContext } from "../../../shared/actor";
import { assertAnnouncementsModule, assertCanSend } from "../policy";
import type { ChannelMessage, NewDeliveryLog } from "../ports";
import type { DeliveryChannel } from "../schemas";
import { announcementSchema, type AnnouncementInput } from "../schemas";
import { errorMessage, sendChannel } from "./channels";
import type { CommunicationDeps } from "./types";

/** HTTP layer owns rate limiting; core only enforces tenant, module and role policy. */
export async function createAnnouncement(
  deps: CommunicationDeps,
  actor: ActorContext,
  input: AnnouncementInput,
) {
  const organizationId = await assertAnnouncementsModule(deps, actor);
  const parsed = announcementSchema.parse(input);
  const recipients = await deps.communication.resolveRecipients(organizationId, {
    target: parsed.target,
    departmentId: parsed.departmentId ?? null,
    personId: parsed.personId ?? null,
  });
  const scopeDepartmentId =
    parsed.target === "department"
      ? parsed.departmentId ?? null
      : parsed.target === "person"
        ? (parsed.departmentId ??
          recipients
            .flatMap((recipient) => recipient.departmentIds)
            .find((id) => actor.ledDepartmentIds.includes(id)) ??
          recipients[0]?.departmentIds[0] ??
          null)
        : null;
  assertCanSend(actor, parsed.target, scopeDepartmentId);

  const announcement = await deps.communication.createAnnouncement(organizationId, {
    ...parsed,
    channels: { ...parsed.channels },
    createdByUserId: actor.userId,
  });
  const recipientUserIds = [...new Set(recipients.map((recipient) => recipient.userId))];
  const message: ChannelMessage = {
    organizationId,
    recipientUserIds,
    title: announcement.title,
    body: announcement.body,
  };
  const logs: NewDeliveryLog[] = [];

  if (parsed.channels.sendInApp) {
    await deps.communication.createNotifications(
      organizationId,
      recipientUserIds.map((userId) => ({
        recipientUserId: userId,
        recipientPersonId:
          recipients.find((recipient) => recipient.userId === userId)?.personId ?? null,
        announcementId: announcement.id,
        title: announcement.title,
        body: announcement.body,
      })),
    );
    logs.push({
      announcementId: announcement.id,
      channel: "in_app",
      recipientCount: recipientUserIds.length,
      status: "sent",
    });
  }

  const externalChannels: readonly [DeliveryChannel, boolean][] = [
    ["email", parsed.channels.sendEmail],
    ["whatsapp", parsed.channels.sendWhatsApp],
    ["push", parsed.channels.sendPush],
  ];
  for (const [channel, enabled] of externalChannels) {
    if (!enabled) continue;
    try {
      await sendChannel(deps, channel, message);
      logs.push({
        announcementId: announcement.id,
        channel,
        recipientCount: recipientUserIds.length,
        status: "sent",
      });
    } catch (error) {
      logs.push({
        announcementId: announcement.id,
        channel,
        recipientCount: recipientUserIds.length,
        status: "failed",
        error: errorMessage(error),
      });
    }
  }

  const deliveryLogs = await deps.communication.createDeliveryLogs(organizationId, logs);
  if (deps.workflow) {
    await deps.workflow.trigger({
      key: "announcement.created",
      organizationId,
      payload: { announcementId: announcement.id, channels: parsed.channels },
    });
  }
  return { announcement, recipientCount: recipientUserIds.length, logs: deliveryLogs };
}
