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


export function createNotificationMethods(
  clock: ClockPort,
  findNotification: (organizationId: string, notificationId: string, recipientUserId: string) => Promise<NotificationRecord | null>,
): Pick<
  CommunicationRepositoryPort,
  | "resolveRecipients" | "findAnnouncement" | "createAnnouncement" | "listNotifications"
  | "countUnread" | "createNotifications" | "markRead" | "markAllRead"
  | "listTemplates" | "createTemplate" | "deleteTemplate"
> {
  return {
    async resolveRecipients(organizationId, filter) {
      if (filter.target === "department" && !filter.departmentId) return [];
      if (filter.target === "person" && !filter.personId) return [];

      const conditions = [eq(schema.member.organizationId, organizationId)];
      if (filter.target === "department") {
        // The department join is organization-scoped: a foreign id matches nothing.
        conditions.push(eq(schema.department.id, filter.departmentId!));
      } else if (filter.target === "person") {
        conditions.push(eq(schema.person.id, filter.personId!));
      }

      const rows = await db
        .select({
          userId: schema.member.userId,
          personId: schema.person.id,
          departmentId: schema.department.id,
        })
        .from(schema.member)
        .leftJoin(
          schema.person,
          and(
            eq(schema.person.organizationId, organizationId),
            eq(schema.person.userId, schema.member.userId),
          ),
        )
        .leftJoin(
          schema.departmentMember,
          eq(schema.departmentMember.personId, schema.person.id),
        )
        .leftJoin(
          schema.department,
          and(
            eq(schema.department.id, schema.departmentMember.departmentId),
            eq(schema.department.organizationId, organizationId),
          ),
        )
        .where(and(...conditions));

      const byUser = new Map<
        string,
        { userId: string; personId: string | null; departmentIds: Set<string> }
      >();
      for (const row of rows) {
        const entry = byUser.get(row.userId) ?? {
          userId: row.userId,
          personId: row.personId,
          departmentIds: new Set<string>(),
        };
        entry.personId = entry.personId ?? row.personId;
        if (row.departmentId) entry.departmentIds.add(row.departmentId);
        byUser.set(row.userId, entry);
      }
      return [...byUser.values()].map(
        (entry): RecipientRecord => ({
          userId: entry.userId,
          personId: entry.personId,
          departmentIds: [...entry.departmentIds],
        }),
      );
    },

    async findAnnouncement(organizationId, announcementId) {
      const rows = await db
        .select()
        .from(schema.backgroundJob)
        .where(
          and(
            eq(schema.backgroundJob.organizationId, organizationId),
            eq(schema.backgroundJob.id, announcementId),
            eq(schema.backgroundJob.type, ANNOUNCEMENT_JOB_TYPE),
          ),
        )
        .limit(1);
      return rows[0] ? toAnnouncement(rows[0]) : null;
    },

    async createAnnouncement(
      organizationId,
      input: AnnouncementData & { createdByUserId: string },
    ) {
      const id = crypto.randomUUID();
      const now = clock.now();
      const rows = await db
        .insert(schema.backgroundJob)
        .values({
          id,
          organizationId,
          type: ANNOUNCEMENT_JOB_TYPE,
          title: input.title,
          status: "completed",
          progress: 100,
          payload: {
            body: input.body,
            target: input.target,
            departmentId: input.departmentId ?? null,
            personId: input.personId ?? null,
            channels: input.channels,
            createdByUserId: input.createdByUserId,
          },
          createdById: input.createdByUserId,
          createdAt: now,
          completedAt: now,
        })
        .returning();
      const announcement = rows[0] ? toAnnouncement(rows[0]) : null;
      if (!announcement) throw new Error("Failed to create announcement.");
      return announcement;
    },

    async listNotifications(organizationId, filter) {
      const conditions = [
        eq(schema.notification.organizationId, organizationId),
        eq(schema.notification.userId, filter.recipientUserId),
      ];
      if (filter.unreadOnly) conditions.push(isNull(schema.notification.readAt));
      const where = and(...conditions);
      const total = await db.$count(schema.notification, where);
      const rows = await selectNotifications(organizationId, where)
        .orderBy(desc(schema.notification.createdAt))
        .limit(filter.limit)
        .offset((filter.page - 1) * filter.limit);
      return pageWithTotal(rows.map(toNotification), total, filter);
    },

    async countUnread(organizationId, recipientUserId) {
      return db.$count(
        schema.notification,
        and(
          eq(schema.notification.organizationId, organizationId),
          eq(schema.notification.userId, recipientUserId),
          isNull(schema.notification.readAt),
        ),
      );
    },

    async createNotifications(organizationId, items: readonly NewNotification[]) {
      if (items.length === 0) return [];
      const now = clock.now();
      const ids = items.map(() => crypto.randomUUID());
      await db.insert(schema.notification).values(
        items.map((item, index) => ({
          id: ids[index],
          organizationId,
          userId: item.recipientUserId,
          type: item.announcementId
            ? `${NOTIFICATION_ANNOUNCEMENT_PREFIX}${item.announcementId}`
            : "message",
          title: item.title,
          body: item.body,
          createdAt: now,
        })),
      );
      const rows = await selectNotifications(
        organizationId,
        and(
          eq(schema.notification.organizationId, organizationId),
          inArray(schema.notification.id, ids),
        ),
      );
      const byId = new Map(rows.map((row) => [row.id, toNotification(row)]));
      return ids.flatMap((id) => {
        const record = byId.get(id);
        return record ? [record] : [];
      });
    },

    async markRead(organizationId, notificationId, recipientUserId) {
      const updated = await db
        .update(schema.notification)
        .set({ readAt: clock.now() })
        .where(
          and(
            eq(schema.notification.organizationId, organizationId),
            eq(schema.notification.id, notificationId),
            eq(schema.notification.userId, recipientUserId),
          ),
        )
        .returning({ id: schema.notification.id });
      if (!updated[0]) throw notFoundError("Notification");
      const record = await findNotification(
        organizationId,
        notificationId,
        recipientUserId,
      );
      if (!record) throw notFoundError("Notification");
      return record;
    },

    async markAllRead(organizationId, recipientUserId) {
      const updated = await db
        .update(schema.notification)
        .set({ readAt: clock.now() })
        .where(
          and(
            eq(schema.notification.organizationId, organizationId),
            eq(schema.notification.userId, recipientUserId),
            isNull(schema.notification.readAt),
          ),
        )
        .returning({ id: schema.notification.id });
      return updated.length;
    },

    async listTemplates(organizationId, filter) {
      const conditions = [eq(schema.organizationMessageTemplate.organizationId, organizationId)];
      if (filter.search) {
        const term = `%${escapeLikePattern(filter.search)}%`;
        conditions.push(ilike(schema.organizationMessageTemplate.title, term));
      }
      const where = and(...conditions);
      const total = await db.$count(schema.organizationMessageTemplate, where);
      const rows = await db
        .select()
        .from(schema.organizationMessageTemplate)
        .where(where)
        .orderBy(desc(schema.organizationMessageTemplate.createdAt))
        .limit(filter.limit)
        .offset((filter.page - 1) * filter.limit);
      return pageWithTotal(rows.map(toTemplate), total, filter);
    },

    async createTemplate(
      organizationId,
      input: MessageTemplateData & { createdByUserId: string },
    ) {
      const id = crypto.randomUUID();
      await db.insert(schema.organizationMessageTemplate).values({
        id,
        organizationId,
        type: encodeTemplateType(id, input.createdByUserId, input.channels),
        title: input.name,
        content: input.body,
        createdAt: clock.now(),
      });
      const rows = await db
        .select()
        .from(schema.organizationMessageTemplate)
        .where(
          and(
            eq(schema.organizationMessageTemplate.organizationId, organizationId),
            eq(schema.organizationMessageTemplate.id, id),
          ),
        )
        .limit(1);
      if (!rows[0]) throw new Error("Failed to create message template.");
      return toTemplate(rows[0]);
    },

    async deleteTemplate(organizationId, templateId) {
      await db
        .delete(schema.organizationMessageTemplate)
        .where(
          and(
            eq(schema.organizationMessageTemplate.organizationId, organizationId),
            eq(schema.organizationMessageTemplate.id, templateId),
          ),
        );
    },
  };
}
