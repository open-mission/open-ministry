/* -------------------------------------------------------------------------- */
/*                               Communication                                */
/* -------------------------------------------------------------------------- */

export type V1AnnouncementTarget = "all" | "department" | "person";
export type V1DeliveryChannel = "in_app" | "whatsapp" | "push" | "email";
export type V1DeliveryStatus = "pending" | "sent" | "failed";

export type V1ChannelsInput = {
  sendInApp?: boolean;
  sendWhatsApp?: boolean;
  sendPush?: boolean;
  sendEmail?: boolean;
};

export type V1Notification = {
  id: string;
  organizationId: string;
  userId: string;
  type: string;
  title: string;
  body: string | null;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

export type V1ListNotificationsParams = {
  unreadOnly?: boolean;
  page?: number;
  limit?: number;
};

export type V1AnnouncementInput = {
  title: string;
  body: string;
  target: V1AnnouncementTarget;
  departmentId?: string;
  personId?: string;
  channels: V1ChannelsInput;
};

export type V1MessageTemplate = {
  id: string;
  organizationId: string;
  name: string;
  body: string;
  channels: V1ChannelsInput;
  createdAt: string;
};

export type V1MessageTemplateInput = {
  name: string;
  body: string;
  channels?: V1ChannelsInput;
};

export type V1ListTemplatesParams = {
  search?: string;
  page?: number;
  limit?: number;
};

export type V1DeliveryLog = {
  id: string;
  organizationId: string;
  announcementId: string | null;
  channel: V1DeliveryChannel;
  status: V1DeliveryStatus;
  recipient: string | null;
  error: string | null;
  createdAt: string;
};

export type V1ListDeliveryLogsParams = {
  status?: V1DeliveryStatus;
  announcementId?: string;
  page?: number;
  limit?: number;
};

/* -------------------------------------------------------------------------- */
/*                                   Tasks                                    */
/* -------------------------------------------------------------------------- */

export type V1TaskStatus = "todo" | "in_progress" | "completed" | "canceled";
export type V1TaskVisibility = "personal" | "department" | "organization";
export type V1TaskDelegationType = "individual" | "shared";
export type V1TaskTab = "all" | "personal" | "delegated" | "department";
export type V1TaskSort = "sortOrder" | "dueDate" | "title";

export type V1Task = {
  id: string;
  organizationId: string;
  title: string;
  description: string | null;
  status: V1TaskStatus;
  visibility: V1TaskVisibility;
  delegationType: V1TaskDelegationType;
  departmentId: string | null;
  assigneeId: string | null;
  createdById: string;
  isPinned: boolean;
  sortOrder: number;
  dueDate: string | null;
  url: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type V1TaskInput = {
  title: string;
  description?: string | null;
  status?: V1TaskStatus;
  visibility?: V1TaskVisibility;
  delegationType?: V1TaskDelegationType;
  departmentId?: string | null;
  assigneeId?: string | null;
  dueDate?: string | null;
  url?: string | null;
};

export type V1UpdateTaskInput = Partial<V1TaskInput>;

export type V1ListTasksParams = {
  search?: string;
  status?: V1TaskStatus;
  visibility?: V1TaskVisibility;
  departmentId?: string;
  assigneeId?: string;
  tab?: V1TaskTab;
  sort?: V1TaskSort;
  page?: number;
  limit?: number;
};

export type V1TaskAuditEntry = {
  id: string;
  taskId: string;
  action: string;
  actorId: string | null;
  details: unknown;
  createdAt: string;
};

/* -------------------------------------------------------------------------- */
/*                                   Bible                                    */
/* -------------------------------------------------------------------------- */

export type V1VerseOfTheDay = {
  reference: string;
  text: string;
  version: string;
  language?: string;
  date?: string;
};

/* -------------------------------------------------------------------------- */
/*                               Jobs & Media                                 */
/* -------------------------------------------------------------------------- */

export type V1JobStatus = "pending" | "processing" | "completed" | "failed";

export type V1BackgroundJob = {
  id: string;
  organizationId: string;
  type: string;
  title: string;
  status: V1JobStatus;
  progress: number;
  error: string | null;
  downloadUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

export type V1ListJobsParams = {
  status?: V1JobStatus;
  page?: number;
  limit?: number;
};

export type V1MediaItem = {
  id: string;
  organizationId: string;
  url: string;
  name: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  createdAt: string;
};

export type V1ListMediaParams = {
  page?: number;
  limit?: number;
};
