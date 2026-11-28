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


export function createDeliveryLogMethods(
  clock: ClockPort,
  findDeliveryRow: (organizationId: string, deliveryId: string) => Promise<JobRow | null>,
): Pick<
  CommunicationRepositoryPort,
  "createDeliveryLogs" | "findDeliveryLog" | "listDeliveryLogs" | "updateDeliveryLog"
> {
  return {
    async createDeliveryLogs(organizationId, items: readonly NewDeliveryLog[]) {
      if (items.length === 0) return [];
      const now = clock.now();
      const entries = items.map((item) => ({
        item,
        id: crypto.randomUUID(),
        mirrorId: crypto.randomUUID(),
      }));
      const rows = await db
        .insert(schema.backgroundJob)
        .values(
          entries.map(({ item, id, mirrorId }) => ({
            id,
            organizationId,
            type: DELIVERY_LOG_JOB_TYPE,
            title: item.channel,
            status: deliveryStatusToJobStatus(item.status),
            progress: 100,
            payload: {
              announcementId: item.announcementId,
              channel: item.channel,
              recipientCount: item.recipientCount,
              mirrorId,
              attempts: item.attempts ?? 1,
            },
            error: item.error ?? null,
            createdAt: now,
            completedAt: now,
          })),
        )
        .returning();
      for (const { item, mirrorId } of entries) {
        await writeDeliveryMirror(organizationId, mirrorId, item, now);
      }
      const mapped = new Map(
        rows.flatMap((row) => {
          const log = toDeliveryLog(row);
          return log ? [[row.id, log] as const] : [];
        }),
      );
      return entries.flatMap(({ id }) => {
        const log = mapped.get(id);
        return log ? [log] : [];
      });
    },

    async findDeliveryLog(organizationId, deliveryId) {
      const row = await findDeliveryRow(organizationId, deliveryId);
      return row ? toDeliveryLog(row) : null;
    },

    async listDeliveryLogs(organizationId, filter) {
      const conditions = [
        eq(schema.backgroundJob.organizationId, organizationId),
        eq(schema.backgroundJob.type, DELIVERY_LOG_JOB_TYPE),
      ];
      if (filter.status) {
        conditions.push(eq(schema.backgroundJob.status, deliveryStatusToJobStatus(filter.status)));
      }
      if (filter.announcementId) {
        conditions.push(
          sql`${schema.backgroundJob.payload}->>'announcementId' = ${filter.announcementId}`,
        );
      }
      const rows = await db
        .select()
        .from(schema.backgroundJob)
        .where(and(...conditions))
        .orderBy(desc(schema.backgroundJob.createdAt));
      const logs = rows
        .flatMap((row) => {
          const log = toDeliveryLog(row);
          return log ? [log] : [];
        })
        .filter((log) => (filter.channel ? log.channel === filter.channel : true))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return paginate(logs, filter);
    },

    async updateDeliveryLog(organizationId, deliveryId, patch) {
      const current = await findDeliveryRow(organizationId, deliveryId);
      if (!current) throw notFoundError("Delivery log");
      const payload = parseDeliveryPayload(current.payload);
      if (!payload) throw notFoundError("Delivery log");
      const now = clock.now();
      const updates: Partial<typeof schema.backgroundJob.$inferInsert> = {
        completedAt: now,
      };
      if (patch.status !== undefined) {
        updates.status = deliveryStatusToJobStatus(patch.status);
      }
      if (patch.error !== undefined) updates.error = patch.error;
      if (patch.attempts !== undefined) {
        // Attempts live in the JSON payload (result holds file metadata only).
        updates.payload = { ...payload, attempts: patch.attempts };
      }
      await db
        .update(schema.backgroundJob)
        .set(updates)
        .where(
          and(
            eq(schema.backgroundJob.organizationId, organizationId),
            eq(schema.backgroundJob.id, deliveryId),
            eq(schema.backgroundJob.type, DELIVERY_LOG_JOB_TYPE),
          ),
        );
      if (payload.mirrorId) {
        await updateDeliveryMirror(
          organizationId,
          payload.mirrorId,
          payload.channel,
          patch,
          now,
        );
      }
      const updated = await findDeliveryRow(organizationId, deliveryId);
      if (!updated) throw notFoundError("Delivery log");
      const log = toDeliveryLog(updated);
      if (!log) throw notFoundError("Delivery log");
      return log;
    },
  };
}
