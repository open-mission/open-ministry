import "server-only";

import { and, desc, eq, ilike, inArray, isNull, sql } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  announcementTargetSchema,
  channelsSchema,
  deliveryChannelSchema,
  deliveryStatusSchema,
  notFoundError,
  paginate,
  systemClock,
  type AnnouncementData,
  type AnnouncementRecord,
  type AnnouncementTarget,
  type ChannelsInput,
  type ClockPort,
  type CommunicationRepositoryPort,
  type DeliveryChannel,
  type DeliveryLogPatch,
  type DeliveryLogRecord,
  type DeliveryStatus,
  type MessageTemplateData,
  type MessageTemplateRecord,
  type NewDeliveryLog,
  type NewNotification,
  type NotificationRecord,
  type Page,
  type RecipientRecord,
} from "@openministry/core";

import { escapeLikePattern } from "../../helpers";

import {
  ANNOUNCEMENT_JOB_TYPE,
  DELIVERY_LOG_JOB_TYPE,
  TEMPLATE_TYPE_PREFIX,
  NOTIFICATION_ANNOUNCEMENT_PREFIX,
  encodeTemplateType,
  deliveryStatusToJobStatus,
  parseAnnouncementPayload,
  parseDeliveryPayload,
  toAnnouncement,
  toTemplate,
  selectNotifications,
  toNotification,
  pageWithTotal,
  toDeliveryLog,
  writeDeliveryMirror,
  updateDeliveryMirror,
  type JobRow,
} from "./wave5-communication-helpers";

import { createNotificationMethods } from "./wave5-communication-notifications";
import { createDeliveryLogMethods } from "./wave5-communication-logs";


export function createDrizzleCommunicationRepository(
  clock: ClockPort = systemClock,
): CommunicationRepositoryPort {
  async function findNotification(
    organizationId: string,
    notificationId: string,
    recipientUserId: string,
  ): Promise<NotificationRecord | null> {
    const rows = await selectNotifications(
      organizationId,
      and(
        eq(schema.notification.organizationId, organizationId),
        eq(schema.notification.id, notificationId),
        eq(schema.notification.userId, recipientUserId),
      ),
    ).limit(1);
    return rows[0] ? toNotification(rows[0]) : null;
  }

  async function findDeliveryRow(
    organizationId: string,
    deliveryId: string,
  ): Promise<JobRow | null> {
    const rows = await db
      .select()
      .from(schema.backgroundJob)
      .where(
        and(
          eq(schema.backgroundJob.organizationId, organizationId),
          eq(schema.backgroundJob.id, deliveryId),
          eq(schema.backgroundJob.type, DELIVERY_LOG_JOB_TYPE),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  return {
    ...createNotificationMethods(clock, findNotification),
    ...createDeliveryLogMethods(clock, findDeliveryRow),
  };
}
