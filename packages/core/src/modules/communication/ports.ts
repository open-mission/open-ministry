import type { Page } from "../../shared/pagination";
import type {
  AnnouncementData,
  AnnouncementTarget,
  ChannelsInput,
  DeliveryChannel,
  DeliveryStatus,
  MessageTemplateData,
} from "./schemas";

export interface NotificationRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly recipientUserId: string;
  readonly recipientPersonId: string | null;
  readonly announcementId: string | null;
  readonly title: string;
  readonly body: string;
  readonly readAt: Date | null;
  readonly createdAt: Date;
}

export interface AnnouncementRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly createdByUserId: string;
  readonly title: string;
  readonly body: string;
  readonly target: AnnouncementTarget;
  readonly departmentId: string | null;
  readonly personId: string | null;
  readonly channels: ChannelsInput;
  readonly createdAt: Date;
}

export interface MessageTemplateRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly createdByUserId: string;
  readonly name: string;
  readonly body: string;
  readonly channels: ChannelsInput;
  readonly createdAt: Date;
}

export interface DeliveryLogRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly announcementId: string;
  readonly channel: DeliveryChannel;
  readonly recipientCount: number;
  readonly status: DeliveryStatus;
  readonly error: string | null;
  readonly attempts: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** Resolved audience member; departmentIds drive leader authorization scope. */
export interface RecipientRecord {
  readonly userId: string;
  readonly personId: string | null;
  readonly departmentIds: readonly string[];
}

export interface NewNotification {
  readonly recipientUserId: string;
  readonly recipientPersonId: string | null;
  readonly announcementId: string | null;
  readonly title: string;
  readonly body: string;
}

export interface NewDeliveryLog {
  readonly announcementId: string;
  readonly channel: DeliveryChannel;
  readonly recipientCount: number;
  readonly status: DeliveryStatus;
  readonly error?: string | null;
  readonly attempts?: number;
}

export interface DeliveryLogPatch {
  readonly status?: DeliveryStatus;
  readonly error?: string | null;
  readonly attempts?: number;
}

export interface CommunicationRepositoryPort {
  resolveRecipients(
    organizationId: string,
    filter: {
      target: AnnouncementTarget;
      departmentId?: string | null;
      personId?: string | null;
    },
  ): Promise<readonly RecipientRecord[]>;
  findAnnouncement(organizationId: string, announcementId: string): Promise<AnnouncementRecord | null>;
  createAnnouncement(
    organizationId: string,
    input: AnnouncementData & { createdByUserId: string },
  ): Promise<AnnouncementRecord>;
  listNotifications(
    organizationId: string,
    filter: { recipientUserId: string; unreadOnly?: boolean; page: number; limit: number },
  ): Promise<Page<NotificationRecord>>;
  countUnread(organizationId: string, recipientUserId: string): Promise<number>;
  createNotifications(
    organizationId: string,
    items: readonly NewNotification[],
  ): Promise<readonly NotificationRecord[]>;
  markRead(
    organizationId: string,
    notificationId: string,
    recipientUserId: string,
  ): Promise<NotificationRecord>;
  markAllRead(organizationId: string, recipientUserId: string): Promise<number>;
  listTemplates(
    organizationId: string,
    filter: { search?: string; page: number; limit: number },
  ): Promise<Page<MessageTemplateRecord>>;
  createTemplate(
    organizationId: string,
    input: MessageTemplateData & { createdByUserId: string },
  ): Promise<MessageTemplateRecord>;
  deleteTemplate(organizationId: string, templateId: string): Promise<void>;
  createDeliveryLogs(
    organizationId: string,
    items: readonly NewDeliveryLog[],
  ): Promise<readonly DeliveryLogRecord[]>;
  findDeliveryLog(organizationId: string, deliveryId: string): Promise<DeliveryLogRecord | null>;
  listDeliveryLogs(
    organizationId: string,
    filter: {
      status?: DeliveryStatus;
      channel?: DeliveryChannel;
      announcementId?: string;
      page: number;
      limit: number;
    },
  ): Promise<Page<DeliveryLogRecord>>;
  updateDeliveryLog(
    organizationId: string,
    deliveryId: string,
    patch: DeliveryLogPatch,
  ): Promise<DeliveryLogRecord>;
}

/** Injected by the host — core never imports transport SDKs or framework code. */
export interface ChannelMessage {
  readonly organizationId: string;
  readonly recipientUserIds: readonly string[];
  readonly title: string;
  readonly body: string;
}

export interface MailerPort {
  send(message: ChannelMessage): Promise<void>;
}

export interface WhatsappPort {
  send(message: ChannelMessage): Promise<void>;
}

export interface PushPort {
  send(message: ChannelMessage): Promise<void>;
}

export interface WorkflowTrigger {
  readonly key: string;
  readonly organizationId: string;
  readonly payload: Record<string, unknown>;
}

export interface WorkflowPort {
  trigger(trigger: WorkflowTrigger): Promise<void>;
}

export interface WhatsappMessageLogItem {
  readonly id: string;
  readonly batchId: string | null;
  readonly type: string;
  readonly recipientPhone: string;
  readonly recipientName: string | null;
  readonly content: string;
  readonly status: "pending" | "sending" | "sent" | "delivered" | "read" | "failed";
  readonly evolutionMessageId: string | null;
  readonly attempts: number;
  readonly lastError: string | null;
  readonly sentAt: Date | null;
  readonly deliveredAt: Date | null;
  readonly readAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface WhatsappLogsPort {
  list(
    organizationId: string,
    filter: {
      limit: number;
      offset: number;
      status?: string;
      type?: string;
      search?: string;
      batchId?: string;
      departmentIds?: readonly string[];
    },
  ): Promise<{ logs: readonly WhatsappMessageLogItem[]; total: number }>;
}
