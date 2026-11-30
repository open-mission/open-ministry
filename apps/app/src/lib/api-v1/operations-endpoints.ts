import { apiV1Request, type ApiV1RequestOptions } from "./client";
import type {
  V1AnnouncementInput,
  V1BackgroundJob,
  V1DeliveryLog,
  V1ListDeliveryLogsParams,
  V1ListJobsParams,
  V1ListMediaParams,
  V1ListNotificationsParams,
  V1ListTasksParams,
  V1ListTemplatesParams,
  V1MediaItem,
  V1MessageTemplate,
  V1MessageTemplateInput,
  V1Notification,
  V1Task,
  V1TaskAuditEntry,
  V1TaskInput,
  V1TaskStatus,
  V1UpdateTaskInput,
  V1VerseOfTheDay,
} from "./operations-types";

export type * from "./operations-types";

function withQuery(path: string, params: Record<string, unknown>) {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    query.set(key, String(value));
  }

  const suffix = query.toString();
  return suffix ? `${path}?${suffix}` : path;
}

/* -------------------------------------------------------------------------- */
/*                               Communication                                */
/* -------------------------------------------------------------------------- */

export function listNotificationsV1(
  params: V1ListNotificationsParams = {},
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Notification[]>(withQuery("/notifications", params), {
    ...options,
    method: "GET",
  });
}

export function getUnreadNotificationsCountV1(options?: ApiV1RequestOptions) {
  return apiV1Request<{ count: number }>("/notifications/unread-count", {
    ...options,
    method: "GET",
  });
}

export function markNotificationReadV1(
  id: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ id: string; read: boolean }>(
    `/notifications/${encodeURIComponent(id)}/read`,
    {
      ...options,
      method: "POST",
    },
  );
}

export function markAllNotificationsReadV1(options?: ApiV1RequestOptions) {
  return apiV1Request<{ count?: number; updated?: number }>(
    "/notifications/read-all",
    {
      ...options,
      method: "POST",
    },
  );
}

export function createAnnouncementV1(
  input: V1AnnouncementInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ id: string }>("/announcements", {
    ...options,
    method: "POST",
    body: input,
  });
}

export function listMessageTemplatesV1(
  params: V1ListTemplatesParams = {},
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1MessageTemplate[]>(
    withQuery("/communication/templates", params),
    {
      ...options,
      method: "GET",
    },
  );
}

export function createMessageTemplateV1(
  input: V1MessageTemplateInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1MessageTemplate>("/communication/templates", {
    ...options,
    method: "POST",
    body: input,
  });
}

export function deleteMessageTemplateV1(
  id: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ id: string }>(
    `/communication/templates/${encodeURIComponent(id)}`,
    {
      ...options,
      method: "DELETE",
    },
  );
}

export function listWhatsappLogsV1(
  params: V1ListDeliveryLogsParams = {},
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1DeliveryLog[]>(
    withQuery("/communication/logs/whatsapp", params),
    {
      ...options,
      method: "GET",
    },
  );
}

export function listEmailLogsV1(
  params: V1ListDeliveryLogsParams = {},
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1DeliveryLog[]>(
    withQuery("/communication/logs/emails", params),
    {
      ...options,
      method: "GET",
    },
  );
}

export function retryWhatsappDeliveryV1(
  deliveryId: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ deliveryId: string; status?: string }>(
    `/communication/whatsapp/${encodeURIComponent(deliveryId)}/retry`,
    {
      ...options,
      method: "POST",
    },
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Tasks                                    */
/* -------------------------------------------------------------------------- */

export function listTasksV1(
  params: V1ListTasksParams = {},
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Task[]>(withQuery("/tasks", params), {
    ...options,
    method: "GET",
  });
}

export function createTaskV1(
  input: V1TaskInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Task>("/tasks", {
    ...options,
    method: "POST",
    body: input,
  });
}

export function getTaskV1(id: string, options?: ApiV1RequestOptions) {
  return apiV1Request<V1Task>(`/tasks/${encodeURIComponent(id)}`, {
    ...options,
    method: "GET",
  });
}

export function updateTaskV1(
  id: string,
  input: V1UpdateTaskInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Task>(`/tasks/${encodeURIComponent(id)}`, {
    ...options,
    method: "PATCH",
    body: input,
  });
}

export function deleteTaskV1(id: string, options?: ApiV1RequestOptions) {
  return apiV1Request<{ id: string }>(`/tasks/${encodeURIComponent(id)}`, {
    ...options,
    method: "DELETE",
  });
}

export function setTaskStatusV1(
  id: string,
  status: V1TaskStatus,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Task>(`/tasks/${encodeURIComponent(id)}/status`, {
    ...options,
    method: "POST",
    body: { status },
  });
}

export function pinTaskV1(
  id: string,
  pinned: boolean,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Task>(`/tasks/${encodeURIComponent(id)}/pin`, {
    ...options,
    method: "POST",
    body: { pinned },
  });
}

export function reorderTasksV1(
  orderedIds: readonly string[],
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ orderedIds: string[] }>("/tasks/order", {
    ...options,
    method: "PUT",
    body: { orderedIds: [...orderedIds] },
  });
}

export function listTaskAuditV1(
  taskId: string,
  params: { page?: number; limit?: number } = {},
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1TaskAuditEntry[]>(
    withQuery(`/tasks/${encodeURIComponent(taskId)}/audit`, params),
    {
      ...options,
      method: "GET",
    },
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Bible                                    */
/* -------------------------------------------------------------------------- */

export function getVerseOfTheDayV1(
  params: { reference?: string; language?: string } = {},
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1VerseOfTheDay>(
    withQuery("/bible/verse-of-the-day", params),
    {
      ...options,
      method: "GET",
    },
  );
}

/* -------------------------------------------------------------------------- */
/*                               Jobs & Media                                 */
/* -------------------------------------------------------------------------- */

export function listJobsV1(
  params: V1ListJobsParams = {},
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1BackgroundJob[]>(withQuery("/jobs", params), {
    ...options,
    method: "GET",
  });
}

export function getJobV1(id: string, options?: ApiV1RequestOptions) {
  return apiV1Request<V1BackgroundJob>(`/jobs/${encodeURIComponent(id)}`, {
    ...options,
    method: "GET",
  });
}

export function deleteJobV1(id: string, options?: ApiV1RequestOptions) {
  return apiV1Request<{ id: string }>(`/jobs/${encodeURIComponent(id)}`, {
    ...options,
    method: "DELETE",
  });
}

export function retryJobV1(id: string, options?: ApiV1RequestOptions) {
  return apiV1Request<V1BackgroundJob>(
    `/jobs/${encodeURIComponent(id)}/retry`,
    { ...options, method: "POST" },
  );
}

export function listMediaV1(
  params: V1ListMediaParams = {},
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1MediaItem[]>(withQuery("/media", params), {
    ...options,
    method: "GET",
  });
}

export function getMediaMetadataV1(id: string, options?: ApiV1RequestOptions) {
  return apiV1Request<V1MediaItem>(`/media/${encodeURIComponent(id)}`, {
    ...options,
    method: "GET",
  });
}

export function deleteMediaV1(id: string, options?: ApiV1RequestOptions) {
  return apiV1Request<{ id: string }>(`/media/${encodeURIComponent(id)}`, {
    ...options,
    method: "DELETE",
  });
}
