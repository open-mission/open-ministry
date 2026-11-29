import { isOrganizationAdmin, type ActorContext } from "../../../shared/actor";
import { forbiddenError } from "../../../shared/errors";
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
  let scopeDepartmentId: string | null = null;
  if (parsed.target === "department") {
    scopeDepartmentId = parsed.departmentId ?? null;
  } else if (parsed.target === "person" && !isOrganizationAdmin(actor)) {
    // Leaders may only reach people who actually belong to a department they lead.
    // A spoofed `departmentId` must not widen that scope.
    const recipient = recipients[0];
    if (parsed.departmentId && !recipient?.departmentIds.includes(parsed.departmentId)) {
      throw forbiddenError("The recipient does not belong to the requested department.");
    }
    const sharedDepartments = (recipient?.departmentIds ?? []).filter((id) =>
      actor.ledDepartmentIds.includes(id),
    );
    if (!sharedDepartments.length) {
      throw forbiddenError("You do not lead a department of this recipient.");
    }
    scopeDepartmentId = parsed.departmentId ?? sharedDepartments[0];
  }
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
