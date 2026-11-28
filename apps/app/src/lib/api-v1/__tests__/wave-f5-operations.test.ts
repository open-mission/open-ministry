import { describe, expect, it } from "bun:test";

import { ApiV1Error } from "../client";
import {
  createAnnouncementV1,
  createMessageTemplateV1,
  createTaskV1,
  deleteJobV1,
  deleteMediaV1,
  deleteMessageTemplateV1,
  deleteTaskV1,
  getJobV1,
  getMediaMetadataV1,
  getTaskV1,
  getUnreadNotificationsCountV1,
  getVerseOfTheDayV1,
  listEmailLogsV1,
  listJobsV1,
  listMediaV1,
  listMessageTemplatesV1,
  listNotificationsV1,
  listTaskAuditV1,
  listTasksV1,
  listWhatsappLogsV1,
  markAllNotificationsReadV1,
  markNotificationReadV1,
  pinTaskV1,
  reorderTasksV1,
  retryWhatsappDeliveryV1,
  setTaskStatusV1,
  updateTaskV1,
} from "../operations-endpoints";

type RecordedCall = {
  url: string;
  init?: RequestInit;
};

function createStubFetch(
  responses: Array<{ status?: number; body: unknown; headers?: Record<string, string> }>,
) {
  const calls: RecordedCall[] = [];
  let cursor = 0;

  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    const next = responses[Math.min(cursor, responses.length - 1)] ?? {
      status: 200,
      body: { data: null },
    };
    cursor += 1;

    return new Response(JSON.stringify(next.body), {
      status: next.status ?? 200,
      headers: {
        "Content-Type": "application/json",
        ...(next.headers ?? {}),
      },
    });
  }) as typeof fetch;

  return { fetchImpl, calls };
}

describe("Onda F5 — Communication endpoints", () => {
  it("handles inbox, unread count, read markers and announcements", async () => {
    const { fetchImpl, calls } = createStubFetch([
      { body: { data: [], meta: { page: 1, limit: 20, total: 0 } } },
      { body: { data: { count: 3 } } },
      { body: { data: { id: "notif-1", read: true } } },
      { body: { data: { updated: 3 } } },
      { status: 201, body: { data: { id: "ann-1" } } },
    ]);

    await listNotificationsV1({ unreadOnly: true, page: 1, limit: 20 }, { fetchImpl });
    const unread = await getUnreadNotificationsCountV1({ fetchImpl });
    await markNotificationReadV1("notif-1", { fetchImpl });
    await markAllNotificationsReadV1({ fetchImpl });
    await createAnnouncementV1(
      {
        title: "Ensaio Geral",
        body: "Sábado às 18h.",
        target: "department",
        departmentId: "dept-1",
        channels: { sendInApp: true, sendWhatsApp: true },
      },
      { fetchImpl },
    );

    expect(unread.data.count).toBe(3);
    expect(calls[0]?.url).toBe("/api/v1/notifications?unreadOnly=true&page=1&limit=20");
    expect(calls[0]?.init?.credentials).toBe("include");
    expect(calls[1]?.url).toBe("/api/v1/notifications/unread-count");
    expect(calls[2]?.url).toBe("/api/v1/notifications/notif-1/read");
    expect(calls[2]?.init?.method).toBe("POST");
    expect(calls[3]?.url).toBe("/api/v1/notifications/read-all");
    expect(calls[4]?.url).toBe("/api/v1/announcements");
    expect(JSON.parse(String(calls[4]?.init?.body))).toMatchObject({
      target: "department",
      departmentId: "dept-1",
    });
  });

  it("handles message templates, delivery logs and WhatsApp retry", async () => {
    const { fetchImpl, calls } = createStubFetch([
      { body: { data: [] } },
      { status: 201, body: { data: { id: "tpl-1", name: "Culto" } } },
      { body: { data: { id: "tpl-1" } } },
      { body: { data: [] } },
      { body: { data: [] } },
      { body: { data: { deliveryId: "del-1" } } },
    ]);

    await listMessageTemplatesV1({ search: "culto" }, { fetchImpl });
    await createMessageTemplateV1({ name: "Culto", body: "Olá!" }, { fetchImpl });
    await deleteMessageTemplateV1("tpl-1", { fetchImpl });
    await listWhatsappLogsV1({ status: "failed" }, { fetchImpl });
    await listEmailLogsV1({ page: 2, limit: 10 }, { fetchImpl });
    await retryWhatsappDeliveryV1("del-1", { fetchImpl });

    expect(calls[0]?.url).toBe("/api/v1/communication/templates?search=culto");
    expect(calls[1]?.init?.method).toBe("POST");
    expect(calls[2]?.url).toBe("/api/v1/communication/templates/tpl-1");
    expect(calls[2]?.init?.method).toBe("DELETE");
    expect(calls[3]?.url).toBe("/api/v1/communication/logs/whatsapp?status=failed");
    expect(calls[4]?.url).toBe("/api/v1/communication/logs/emails?page=2&limit=10");
    expect(calls[5]?.url).toBe("/api/v1/communication/whatsapp/del-1/retry");
    expect(calls[5]?.init?.method).toBe("POST");
  });
});

describe("Onda F5 — Tasks, Bible, Jobs & Media endpoints", () => {
  it("handles full task lifecycle, status, pin, reorder and audit", async () => {
    const { fetchImpl, calls } = createStubFetch([
      { body: { data: [] } },
      { status: 201, body: { data: { id: "task-1", title: "Revisar som" } } },
      { body: { data: { id: "task-1" } } },
      { body: { data: { id: "task-1", title: "Revisar som PA" } } },
      { body: { data: { id: "task-1", status: "completed" } } },
      { body: { data: { id: "task-1", isPinned: true } } },
      { body: { data: { orderedIds: ["task-2", "task-1"] } } },
      { body: { data: [] } },
      { body: { data: { id: "task-1" } } },
    ]);

    await listTasksV1({ tab: "department", status: "todo", sort: "dueDate" }, { fetchImpl });
    await createTaskV1({ title: "Revisar som", visibility: "personal" }, { fetchImpl });
    await getTaskV1("task-1", { fetchImpl });
    await updateTaskV1("task-1", { title: "Revisar som PA" }, { fetchImpl });
    await setTaskStatusV1("task-1", "completed", { fetchImpl });
    await pinTaskV1("task-1", true, { fetchImpl });
    await reorderTasksV1(["task-2", "task-1"], { fetchImpl });
    await listTaskAuditV1("task-1", { page: 1, limit: 20 }, { fetchImpl });
    await deleteTaskV1("task-1", { fetchImpl });

    expect(calls[0]?.url).toBe("/api/v1/tasks?tab=department&status=todo&sort=dueDate");
    expect(calls[1]?.url).toBe("/api/v1/tasks");
    expect(calls[1]?.init?.method).toBe("POST");
    expect(calls[2]?.url).toBe("/api/v1/tasks/task-1");
    expect(calls[3]?.init?.method).toBe("PATCH");
    expect(calls[4]?.url).toBe("/api/v1/tasks/task-1/status");
    expect(JSON.parse(String(calls[4]?.init?.body))).toEqual({ status: "completed" });
    expect(calls[5]?.url).toBe("/api/v1/tasks/task-1/pin");
    expect(JSON.parse(String(calls[5]?.init?.body))).toEqual({ pinned: true });
    expect(calls[6]?.url).toBe("/api/v1/tasks/order");
    expect(calls[6]?.init?.method).toBe("PUT");
    expect(calls[7]?.url).toBe("/api/v1/tasks/task-1/audit?page=1&limit=20");
    expect(calls[8]?.init?.method).toBe("DELETE");
  });

  it("handles Bible verse-of-the-day, Jobs and Media endpoints and errors", async () => {
    const { fetchImpl, calls } = createStubFetch([
      { body: { data: { reference: "Salmos 23:1", text: "O Senhor é o meu pastor", version: "NVI" } } },
      { body: { data: [] } },
      { body: { data: { id: "job-1", status: "completed" } } },
      { body: { data: { id: "job-1" } } },
      { body: { data: [] } },
      { body: { data: { id: "media-1" } } },
      { body: { data: { id: "media-1" } } },
      {
        status: 403,
        body: { error: { code: "FORBIDDEN", message: "Personal task is private." } },
      },
    ]);

    const votd = await getVerseOfTheDayV1({ language: "pt" }, { fetchImpl });
    await listJobsV1({ status: "processing" }, { fetchImpl });
    await getJobV1("job-1", { fetchImpl });
    await deleteJobV1("job-1", { fetchImpl });
    await listMediaV1({ page: 1, limit: 15 }, { fetchImpl });
    await getMediaMetadataV1("media-1", { fetchImpl });
    await deleteMediaV1("media-1", { fetchImpl });

    expect(votd.data.reference).toBe("Salmos 23:1");
    expect(calls[0]?.url).toBe("/api/v1/bible/verse-of-the-day?language=pt");
    expect(calls[1]?.url).toBe("/api/v1/jobs?status=processing");
    expect(calls[2]?.url).toBe("/api/v1/jobs/job-1");
    expect(calls[3]?.init?.method).toBe("DELETE");
    expect(calls[4]?.url).toBe("/api/v1/media?page=1&limit=15");
    expect(calls[5]?.url).toBe("/api/v1/media/media-1");
    expect(calls[6]?.init?.method).toBe("DELETE");

    let caught: unknown;
    try {
      await setTaskStatusV1("task-private", "completed", { fetchImpl });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ApiV1Error);
    expect((caught as ApiV1Error).status).toBe(403);
  });
});
