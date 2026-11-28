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

/**
 * Wave 5 communication adapter.
 *
 * No `announcement` or `delivery_log` table exists in the current schema, so
 * those records are persisted as reserved `background_job` rows (jsonb payload
 * + native status/error columns). Their reserved type is filtered out of the
 * jobs/media adapters. External-channel delivery logs are additionally mirrored
 * into `whatsapp_message_log` / `email_message_log` (status/attempts), which are
 * the tables the host's log screens already read.
 *
 * Every statement is organization-scoped, either directly or through a join to
 * an organization-scoped parent table.
 */

export const ANNOUNCEMENT_JOB_TYPE = "announcement";
export const DELIVERY_LOG_JOB_TYPE = "delivery_log";
export const TEMPLATE_TYPE_PREFIX = "api:";
export const NOTIFICATION_ANNOUNCEMENT_PREFIX = "announcement:";
export const DEFAULT_TEMPLATE_CHANNELS: ChannelsInput = {
  sendInApp: true,
  sendWhatsApp: false,
  sendPush: false,
  sendEmail: false,
};

export type JobRow = typeof schema.backgroundJob.$inferSelect;
export type TemplateRow = typeof schema.organizationMessageTemplate.$inferSelect;

export type AnnouncementPayload = {
  readonly target: AnnouncementTarget;
  readonly departmentId: string | null;
  readonly personId: string | null;
  readonly channels: ChannelsInput;
  readonly body: string;
};

export type DeliveryPayload = {
  readonly announcementId: string;
  readonly channel: DeliveryChannel;
  readonly recipientCount: number;
  readonly mirrorId: string | null;
  readonly attempts: number;
};

export function parseAnnouncementPayload(raw: unknown): AnnouncementPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const target = announcementTargetSchema.safeParse(value.target);
  const channels = channelsSchema.safeParse(value.channels);
  if (!target.success || !channels.success || typeof value.body !== "string") return null;
  return {
    target: target.data,
    departmentId: typeof value.departmentId === "string" ? value.departmentId : null,
    personId: typeof value.personId === "string" ? value.personId : null,
    channels: channels.data,
    body: value.body,
  };
}

export function parseDeliveryPayload(raw: unknown): DeliveryPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const channel = deliveryChannelSchema.safeParse(value.channel);
  if (
    !channel.success ||
    typeof value.announcementId !== "string" ||
    typeof value.recipientCount !== "number"
  ) {
    return null;
  }
  return {
    announcementId: value.announcementId,
    channel: channel.data,
    recipientCount: value.recipientCount,
    mirrorId: typeof value.mirrorId === "string" ? value.mirrorId : null,
    attempts: typeof value.attempts === "number" ? value.attempts : 1,
  };
}

export function toAnnouncement(row: JobRow): AnnouncementRecord | null {
  const payload = parseAnnouncementPayload(row.payload);
  if (!payload) return null;
  return {
    id: row.id,
    organizationId: row.organizationId,
    createdByUserId: row.createdById ?? "",
    title: row.title,
    body: payload.body,
    target: payload.target,
    departmentId: payload.departmentId,
    personId: payload.personId,
    channels: payload.channels,
    createdAt: row.createdAt,
  };
}

/** `type` carries the API template metadata; the host uses a fixed enum there. */
export function encodeTemplateType(id: string, createdByUserId: string, channels: ChannelsInput): string {
  return `${TEMPLATE_TYPE_PREFIX}${id}:${createdByUserId}:${encodeURIComponent(JSON.stringify(channels))}`;
}

export function parseTemplateType(type: string): { createdByUserId: string; channels: ChannelsInput } {
  const rest = type.startsWith(TEMPLATE_TYPE_PREFIX)
    ? type.slice(TEMPLATE_TYPE_PREFIX.length)
    : "";
  const separator = rest.indexOf(":");
  const createdByUserId = separator >= 0 ? rest.slice(0, separator) : "";
  const encoded = separator >= 0 ? rest.slice(separator + 1) : "";
  try {
    const parsed = channelsSchema.safeParse(JSON.parse(decodeURIComponent(encoded)));
    return { createdByUserId, channels: parsed.success ? parsed.data : DEFAULT_TEMPLATE_CHANNELS };
  } catch {
    return { createdByUserId, channels: DEFAULT_TEMPLATE_CHANNELS };
  }
}

export function toTemplate(row: TemplateRow): MessageTemplateRecord {
  const { createdByUserId, channels } = parseTemplateType(row.type);
  return {
    id: row.id,
    organizationId: row.organizationId,
    createdByUserId,
    name: row.title,
    body: row.content,
    channels,
    createdAt: row.createdAt,
  };
}

export const notificationColumns = {
  id: schema.notification.id,
  organizationId: schema.notification.organizationId,
  userId: schema.notification.userId,
  title: schema.notification.title,
  body: schema.notification.body,
  type: schema.notification.type,
  readAt: schema.notification.readAt,
  createdAt: schema.notification.createdAt,
  personId: schema.person.id,
};

export type NotificationRow = {
  readonly id: string;
  readonly organizationId: string;
  readonly userId: string;
  readonly title: string;
  readonly body: string | null;
  readonly type: string;
  readonly readAt: Date | null;
  readonly createdAt: Date;
  readonly personId: string | null;
};

export function selectNotifications(organizationId: string, where: ReturnType<typeof and>) {
  // `person.userId` is unique per organization, so the join cannot duplicate rows.
  return db
    .select(notificationColumns)
    .from(schema.notification)
    .leftJoin(
      schema.person,
      and(
        eq(schema.person.organizationId, organizationId),
        eq(schema.person.userId, schema.notification.userId),
      ),
    )
    .where(where);
}

export function toNotification(row: NotificationRow): NotificationRecord {
  return {
    id: row.id,
    organizationId: row.organizationId,
    recipientUserId: row.userId,
    // The person link is resolved from the organization-scoped person table.
    recipientPersonId: row.personId,
    announcementId: row.type.startsWith(NOTIFICATION_ANNOUNCEMENT_PREFIX)
      ? row.type.slice(NOTIFICATION_ANNOUNCEMENT_PREFIX.length)
      : null,
    title: row.title,
    body: row.body ?? "",
    readAt: row.readAt,
    createdAt: row.createdAt,
  };
}

/** SQL-side count + paginated rows need an explicit meta (core `paginate` slices a full list). */
export function pageWithTotal<T>(
  items: readonly T[],
  total: number,
  filter: { page: number; limit: number },
): Page<T> {
  return {
    items,
    meta: {
      page: filter.page,
      limit: filter.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filter.limit)),
      hasNext: filter.page * filter.limit < total,
    },
  };
}

export function deliveryStatusToJobStatus(status: DeliveryStatus): string {
  if (status === "sent") return "completed";
  if (status === "failed") return "failed";
  return "pending";
}

export function jobStatusToDeliveryStatus(status: string): DeliveryStatus {
  const parsed = deliveryStatusSchema.safeParse(status === "completed" ? "sent" : status);
  return parsed.success ? parsed.data : "pending";
}

export function toDeliveryLog(row: JobRow): DeliveryLogRecord | null {
  const payload = parseDeliveryPayload(row.payload);
  if (!payload) return null;
  return {
    id: row.id,
    organizationId: row.organizationId,
    announcementId: payload.announcementId,
    channel: payload.channel,
    recipientCount: payload.recipientCount,
    status: jobStatusToDeliveryStatus(row.status),
    error: row.error ?? null,
    attempts: payload.attempts,
    createdAt: row.createdAt,
    // background_job has no updatedAt; completion time is its last-write stamp.
    updatedAt: row.completedAt ?? row.createdAt,
  };
}

export async function writeDeliveryMirror(
  organizationId: string,
  mirrorId: string,
  item: NewDeliveryLog,
  createdAt: Date,
): Promise<void> {
  const status = deliveryStatusSchema.parse(item.status);
  const attempts = item.attempts ?? 1;
  if (item.channel === "whatsapp") {
    await db.insert(schema.whatsappMessageLog).values({
      id: mirrorId,
      organizationId,
      batchId: item.announcementId,
      type: "announcement",
      // Batch-level log: the port carries a recipient count, not phone numbers.
      recipientPhone: `batch-${mirrorId}`,
      content: "",
      status,
      attempts,
      lastError: item.error ?? null,
      sentAt: status === "sent" ? createdAt : null,
      createdAt,
      updatedAt: createdAt,
    });
    return;
  }
  if (item.channel === "email") {
    await db.insert(schema.emailMessageLog).values({
      id: mirrorId,
      organizationId,
      batchId: item.announcementId,
      type: "announcement",
      recipientEmail: `batch-${mirrorId}@invalid.local`,
      subject: "announcement",
      htmlContent: "",
      status,
      attempts,
      lastError: item.error ?? null,
      sentAt: status === "sent" ? createdAt : null,
      createdAt,
      updatedAt: createdAt,
    });
  }
}

export async function updateDeliveryMirror(
  organizationId: string,
  mirrorId: string,
  channel: DeliveryChannel,
  patch: DeliveryLogPatch,
  updatedAt: Date,
): Promise<void> {
  if (channel === "whatsapp") {
    const values: Partial<typeof schema.whatsappMessageLog.$inferInsert> = { updatedAt };
    if (patch.status !== undefined) values.status = patch.status;
    if (patch.error !== undefined) values.lastError = patch.error;
    if (patch.attempts !== undefined) values.attempts = patch.attempts;
    await db
      .update(schema.whatsappMessageLog)
      .set(values)
      .where(
        and(
          eq(schema.whatsappMessageLog.organizationId, organizationId),
          eq(schema.whatsappMessageLog.id, mirrorId),
        ),
      );
    return;
  }
  if (channel === "email") {
    const values: Partial<typeof schema.emailMessageLog.$inferInsert> = { updatedAt };
    if (patch.status !== undefined) values.status = patch.status;
    if (patch.error !== undefined) values.lastError = patch.error;
    if (patch.attempts !== undefined) values.attempts = patch.attempts;
    await db
      .update(schema.emailMessageLog)
      .set(values)
      .where(
        and(
          eq(schema.emailMessageLog.organizationId, organizationId),
          eq(schema.emailMessageLog.id, mirrorId),
        ),
      );
  }
}
