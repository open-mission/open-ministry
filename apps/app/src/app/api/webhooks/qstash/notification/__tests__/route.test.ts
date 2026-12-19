import { beforeEach, describe, expect, it, mock } from "bun:test";

let status = "pending";
let attempts = 0;
let configAvailable = true;
let sendResult: { ok: boolean; messageId?: string; error?: string } = {
  ok: true,
  messageId: "evo-1",
};
let sendError: Error | null = null;
let sends = 0;

mock.module("server-only", () => ({}));
mock.module("@/lib/queue", () => ({
  verifyQueueEndpointAuth: async () => ({ ok: true }),
}));
mock.module("@/lib/notification-service", () => ({
  getOrganizationEvolutionConfig: async () => ({ config: configAvailable ? {} : null }),
  buildWhatsAppMessageText: () => "assignment",
}));
mock.module("@/lib/evolution-api", () => ({
  sendEvolutionTextMessage: async () => {
    sends++;
    if (sendError) throw sendError;
    return sendResult;
  },
}));
mock.module("@/db", () => ({
  db: {
    update: () => {
      let fields: Record<string, unknown> = {};
      return {
        set: (next: Record<string, unknown>) => {
          fields = next;
          return {
            where: () => ({
              returning: async () => {
                if (fields.status === "sending") {
                  if (status !== "pending") return [];
                  status = "sending";
                  attempts++;
                  return [{ id: "log-1" }];
                }
                status = String(fields.status);
                return [];
              },
              then: (resolve: (value: unknown[]) => unknown) => {
                status = String(fields.status);
                return Promise.resolve(resolve([]));
              },
            }),
          };
        },
      };
    },
  },
}));

const { POST } = await import("@/app/api/webhooks/qstash/notification/route");

function request(retryCount = 0): Request {
  return new Request("https://app.test/api/webhooks/qstash/notification", {
    method: "POST",
    headers: retryCount > 0 ? { "upstash-retried": String(retryCount) } : {},
    body: JSON.stringify({
      organizationId: "org-1",
      recipientPhone: "+5511999999999",
      type: "assignment",
      whatsappLogId: "log-1",
      title: "Escala",
    }),
  });
}

beforeEach(() => {
  status = "pending";
  attempts = 0;
  configAvailable = true;
  sendResult = { ok: true, messageId: "evo-1" };
  sendError = null;
  sends = 0;
});

describe("QStash assignment notification route", () => {
  it("persists sent state after a successful send", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(status).toBe("sent");
    expect(attempts).toBe(1);
    expect(sends).toBe(1);
  });

  it("keeps an unavailable channel pending while QStash retries remain", async () => {
    configAvailable = false;
    const response = await POST(request());
    expect(response.status).toBe(502);
    expect(status).toBe("pending");
    expect(sends).toBe(0);
  });

  it("skips a replay after the log is sent", async () => {
    status = "sent";
    const response = await POST(request(1));
    expect(response.status).toBe(200);
    expect(sends).toBe(0);
    expect(attempts).toBe(0);
  });

  it("keeps thrown provider errors pending while QStash retries remain", async () => {
    sendError = new Error("provider timeout");
    const response = await POST(request());
    expect(response.status).toBe(500);
    expect(status).toBe("pending");
    expect(attempts).toBe(1);
  });

  it("keeps provider rejection pending while QStash retries remain", async () => {
    sendResult = { ok: false, error: "provider rejected" };
    const response = await POST(request());
    expect(response.status).toBe(502);
    expect(status).toBe("pending");
    expect(attempts).toBe(1);
  });

  it("marks the final failed attempt terminal and ignores later stale retries", async () => {
    sendResult = { ok: false, error: "provider rejected" };
    const finalAttempt = await POST(request(3));
    expect(finalAttempt.status).toBe(502);
    expect(status).toBe("failed");
    expect(attempts).toBe(1);

    const staleRetry = await POST(request(3));
    expect(staleRetry.status).toBe(200);
    expect(status).toBe("failed");
    expect(attempts).toBe(1);
    expect(sends).toBe(1);
  });
});
