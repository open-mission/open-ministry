import { notFoundError } from "../../shared/errors";
import { paginate, type Page } from "../../shared/pagination";
import type { ClockPort } from "../../shared/clock";
import type {
  AnnouncementRecord,
  CommunicationRepositoryPort,
  DeliveryLogRecord,
  MessageTemplateRecord,
  NewDeliveryLog,
  NewNotification,
  NotificationRecord,
  RecipientRecord,
} from "./ports";
import type { AnnouncementData, MessageTemplateData } from "./schemas";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export interface CommunicationSeed {
  readonly recipients?: readonly {
    readonly organizationId: string;
    readonly userId: string;
    readonly personId?: string | null;
    readonly departmentIds?: readonly string[];
  }[];
}

/** In-memory fake with strict organizationId scoping on every operation. */
export function createInMemoryCommunicationRepository(
  clock: ClockPort,
  seed: CommunicationSeed = {},
): CommunicationRepositoryPort {
  const notifications: Mutable<NotificationRecord>[] = [];
  const announcements: Mutable<AnnouncementRecord>[] = [];
  const templates: Mutable<MessageTemplateRecord>[] = [];
  const logs: Mutable<DeliveryLogRecord>[] = [];
  const recipients: Mutable<RecipientRecord & { organizationId: string }>[] = (
    seed.recipients ?? []
  ).map((item) => ({
    organizationId: item.organizationId,
    userId: item.userId,
    personId: item.personId ?? null,
    departmentIds: [...(item.departmentIds ?? [])],
  }));
  let sequence = 0;
  const nextId = (prefix: string) => `${prefix}-${++sequence}`;
  const now = () => clock.now();

  return {
    async resolveRecipients(organizationId, filter) {
      return recipients
        .filter((item) => item.organizationId === organizationId)
        .filter((item) => {
          if (filter.target === "department") {
            return Boolean(filter.departmentId && item.departmentIds.includes(filter.departmentId));
          }
          if (filter.target === "person") {
            return Boolean(filter.personId && item.personId === filter.personId);
          }
          return true;
        })
        .map(({ organizationId: _organizationId, ...item }) => ({
          ...item,
          departmentIds: [...item.departmentIds],
        }));
    },
    async findAnnouncement(organizationId, announcementId) {
      const row = announcements.find(
        (item) => item.organizationId === organizationId && item.id === announcementId,
      );
      return row ? { ...row, channels: { ...row.channels } } : null;
    },
    async createAnnouncement(organizationId, input: AnnouncementData & { createdByUserId: string }) {
      const row: Mutable<AnnouncementRecord> = {
        id: nextId("announcement"),
        organizationId,
        createdByUserId: input.createdByUserId,
        title: input.title,
        body: input.body,
        target: input.target,
        departmentId: input.departmentId ?? null,
        personId: input.personId ?? null,
        channels: { ...input.channels },
        createdAt: now(),
      };
      announcements.push(row);
      return { ...row, channels: { ...row.channels } };
    },
    async listNotifications(organizationId, filter) {
      const rows = notifications
        .filter(
          (item) =>
            item.organizationId === organizationId && item.recipientUserId === filter.recipientUserId,
        )
        .filter((item) => (filter.unreadOnly ? item.readAt === null : true))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return paginate(rows, filter) as Page<NotificationRecord>;
    },
    async countUnread(organizationId, recipientUserId) {
      return notifications.filter(
        (item) =>
          item.organizationId === organizationId &&
          item.recipientUserId === recipientUserId &&
          item.readAt === null,
      ).length;
    },
    async createNotifications(organizationId, items: readonly NewNotification[]) {
      return items.map((item) => {
        const row: Mutable<NotificationRecord> = {
          id: nextId("notification"),
          organizationId,
          ...item,
          readAt: null,
          createdAt: now(),
        };
        notifications.push(row);
        return { ...row };
      });
    },
    async markRead(organizationId, notificationId, recipientUserId) {
      const row = notifications.find(
        (item) =>
          item.organizationId === organizationId &&
          item.id === notificationId &&
          item.recipientUserId === recipientUserId,
      );
      if (!row) throw notFoundError("Notification");
      row.readAt = now();
      return { ...row };
    },
    async markAllRead(organizationId, recipientUserId) {
      let updated = 0;
      for (const row of notifications) {
        if (
          row.organizationId === organizationId &&
          row.recipientUserId === recipientUserId &&
          row.readAt === null
        ) {
          row.readAt = now();
          updated += 1;
        }
      }
      return updated;
    },
    async listTemplates(organizationId, filter) {
      const term = filter.search?.toLowerCase();
      const rows = templates
        .filter((item) => item.organizationId === organizationId)
        .filter((item) => (term ? item.name.toLowerCase().includes(term) : true))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return paginate(rows, filter) as Page<MessageTemplateRecord>;
    },
    async createTemplate(
      organizationId,
      input: MessageTemplateData & { createdByUserId: string },
    ) {
      const row: Mutable<MessageTemplateRecord> = {
        id: nextId("template"),
        organizationId,
        createdByUserId: input.createdByUserId,
        name: input.name,
        body: input.body,
        channels: { ...input.channels },
        createdAt: now(),
      };
      templates.push(row);
      return { ...row, channels: { ...row.channels } };
    },
    async deleteTemplate(organizationId, templateId) {
      const index = templates.findIndex(
        (item) => item.organizationId === organizationId && item.id === templateId,
      );
      if (index >= 0) templates.splice(index, 1);
    },
    async createDeliveryLogs(organizationId, items: readonly NewDeliveryLog[]) {
      return items.map((item) => {
        const timestamp = now();
        const row: Mutable<DeliveryLogRecord> = {
          id: nextId("delivery"),
          organizationId,
          announcementId: item.announcementId,
          channel: item.channel,
          recipientCount: item.recipientCount,
          status: item.status,
          error: item.error ?? null,
          attempts: item.attempts ?? 1,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        logs.push(row);
        return { ...row };
      });
    },
    async findDeliveryLog(organizationId, deliveryId) {
      const row = logs.find(
        (item) => item.organizationId === organizationId && item.id === deliveryId,
      );
      return row ? { ...row } : null;
    },
    async listDeliveryLogs(organizationId, filter) {
      const rows = logs
        .filter((item) => item.organizationId === organizationId)
        .filter((item) => (filter.status ? item.status === filter.status : true))
        .filter((item) => (filter.channel ? item.channel === filter.channel : true))
        .filter((item) =>
          filter.announcementId ? item.announcementId === filter.announcementId : true,
        )
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return paginate(rows, filter) as Page<DeliveryLogRecord>;
    },
    async updateDeliveryLog(organizationId, deliveryId, patch) {
      const row = logs.find(
        (item) => item.organizationId === organizationId && item.id === deliveryId,
      );
      if (!row) throw notFoundError("Delivery log");
      Object.assign(row, patch, { updatedAt: now() });
      return { ...row };
    },
  };
}
