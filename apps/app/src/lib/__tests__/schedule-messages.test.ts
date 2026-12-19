import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";

mock.module("server-only", () => ({}));

const enqueued: {
  job: any;
  options?: { delaySeconds?: number };
  execute: (job: any) => Promise<void>;
}[] = [];
// Espalha o módulo real: substituir só uma função com um mock parcial faz as
// suítes seguintes (mesmo processo) falharem em exports que sumiram.
const realQueue = await import("@/lib/queue");
mock.module("@/lib/queue", () => ({
  ...realQueue,
  enqueueNotificationJob: async (job: any, execute: (job: any) => Promise<void>, options?: { delaySeconds?: number }) => {
    enqueued.push({ job, execute, options });
    return { enqueued: true };
  },
}));

const realNotificationService = await import("@/lib/notification-service");
let evolutionConfigAvailable = true;
mock.module("@/lib/notification-service", () => ({
  ...realNotificationService,
  getOrganizationEvolutionConfig: async () => ({
    config: evolutionConfigAvailable
      ? { apiUrl: "https://evo.example.com", apiKey: "t", instanceName: "igreja" }
      : null,
  }),
  buildWhatsAppMessageText: () => "texto de escala",
}));

const realTemplates = await import("@/lib/message-templates-server");
mock.module("@/lib/message-templates-server", () => ({
  ...realTemplates,
  renderOrganizationMessageText: async ({ variables }: any) => `Olá ${variables.name}`,
}));

const afterCallbacks: (() => Promise<void>)[] = [];
mock.module("next/server", () => ({
  after: (callback: () => Promise<void>) => afterCallbacks.push(callback),
}));

let insertedLogs: any[] = [];
let existingLogs: { personId: string | null; status: string }[] = [];
let assignments: any[] = [];

mock.module("@/db", () => ({
  db: {
    query: {
      schedule: { findFirst: async () => ({ id: "sched-1" }) },
      scheduleAssignment: { findMany: async () => assignments },
      whatsappMessageLog: { findMany: async () => existingLogs },
    },
    insert: () => ({
      values: async (values: any) => {
        insertedLogs.push(values);
      },
    }),
    update: () => ({
      set: () => ({ where: async () => ({ rowCount: 1 }) }),
    }),
  },
}));

const { queueScheduleMessagesForDepartment, SCHEDULE_MESSAGE_SPACING_SECONDS } =
  await import("@/lib/schedule-messages");

// Nesta suíte o módulo de fila é substituído; devolver o registro real evita
// contaminar as suítes seguintes que rodam no mesmo processo.
afterAll(() => {
  mock.restore();
});

const event = {
  id: "event-1",
  title: "Culto da Manhã",
  startsAt: new Date("2026-12-06T12:00:00Z"),
};

const department = {
  organizationId: "org-1",
  churchName: "Igreja PCM",
  event,
  departmentId: "dep-1",
  departmentName: "Louvor",
  actorId: "user-1",
};

function assignment(id: string, person: Record<string, unknown>, functionName = "Vocal") {
  return {
    id,
    person: {
      id: person.id,
      name: person.name,
      phone: person.phone ?? null,
      email: null,
      userId: null,
      user: null,
    },
    function: { name: functionName },
  };
}

describe("queueScheduleMessagesForDepartment", () => {
  beforeEach(() => {
    enqueued.length = 0;
    afterCallbacks.length = 0;
    insertedLogs = [];
    existingLogs = [];
    assignments = [];
    evolutionConfigAvailable = true;
  });

  it("enfileira uma mensagem por pessoa, espaçadas no tempo", async () => {
    assignments = [
      assignment("a1", { id: "p1", name: "Ana", phone: "11999990001" }),
      assignment("a2", { id: "p2", name: "Bia", phone: "11999990002" }),
      assignment("a3", { id: "p3", name: "Caio", phone: "11999990003" }),
    ];

    const result = await queueScheduleMessagesForDepartment(department);

    expect(result).toMatchObject({ ok: true, queued: 3, skipped: 0 });
    expect(enqueued).toHaveLength(3);
    expect(enqueued.map((item) => item.options?.delaySeconds)).toEqual([
      0,
      SCHEDULE_MESSAGE_SPACING_SECONDS,
      SCHEDULE_MESSAGE_SPACING_SECONDS * 2,
    ]);
    expect(enqueued[1].job.metadata.typingDelayMs).toBeGreaterThan(0);
  });

  it("agrupa funções da mesma pessoa em uma única mensagem", async () => {
    assignments = [
      assignment("a1", { id: "p1", name: "Ana", phone: "11999990001" }, "Vocal"),
      assignment("a2", { id: "p1", name: "Ana", phone: "11999990001" }, "Teclado"),
    ];

    const result = await queueScheduleMessagesForDepartment(department);

    expect(result).toMatchObject({ ok: true, queued: 1 });
    expect(enqueued[0].job.metadata.functionName).toContain("Vocal / Teclado");
  });

  it("pula quem já recebeu ou está na fila para este evento", async () => {
    assignments = [
      assignment("a1", { id: "p1", name: "Ana", phone: "11999990001" }),
      assignment("a2", { id: "p2", name: "Bia", phone: "11999990002" }),
    ];
    existingLogs = [{ personId: "p1", status: "sent" }];

    const result = await queueScheduleMessagesForDepartment(department);

    expect(result).toMatchObject({ ok: true, queued: 1, skipped: 1 });
    expect(insertedLogs).toHaveLength(1);
    expect(insertedLogs[0].personId).toBe("p2");
  });

  it("records missing phones as failed history", async () => {
    assignments = [
      assignment("a1", { id: "p1", name: "Ana", phone: null }),
      assignment("a2", { id: "p2", name: "Bia", phone: "11999990002" }),
    ];

    const result = await queueScheduleMessagesForDepartment(department);

    expect(result).toMatchObject({ ok: true, queued: 1, skipped: 0, failed: 1, missingPhone: 1 });
    expect(insertedLogs[0]).toMatchObject({ recipientPhone: "", status: "failed" });
  });

  it("não enfileira nada quando todas já receberam", async () => {
    assignments = [assignment("a1", { id: "p1", name: "Ana", phone: "11999990001" })];
    existingLogs = [{ personId: "p1", status: "sent" }];

    const result = await queueScheduleMessagesForDepartment(department);

    expect(result).toMatchObject({ ok: true, queued: 0, skipped: 1 });
    expect(enqueued).toHaveLength(0);
  });

  it("deduplicates delivered and read messages", async () => {
    assignments = [
      assignment("a1", { id: "p1", name: "Ana", phone: "11999990001" }),
      assignment("a2", { id: "p2", name: "Bia", phone: "11999990002" }),
    ];
    existingLogs = [
      { personId: "p1", status: "delivered" },
      { personId: "p2", status: "read" },
    ];

    const result = await queueScheduleMessagesForDepartment(department);

    expect(result).toMatchObject({ ok: true, queued: 0, skipped: 2, failed: 0 });
    expect(enqueued).toHaveLength(0);
  });

  it("allows mode all to create a new log after sent", async () => {
    assignments = [assignment("a1", { id: "p1", name: "Ana", phone: "11999990001" })];
    existingLogs = [{ personId: "p1", status: "sent" }];

    const result = await queueScheduleMessagesForDepartment({ ...department, mode: "all" });

    expect(result).toMatchObject({ ok: true, queued: 1, skipped: 0, failed: 0 });
    expect(insertedLogs).toHaveLength(1);
  });

  it("defers the inline fallback until after the response", async () => {
    assignments = [assignment("a1", { id: "p1", name: "Ana", phone: "11999990001" })];
    await queueScheduleMessagesForDepartment(department);

    await enqueued[0].execute(enqueued[0].job);

    expect(afterCallbacks).toHaveLength(1);
  });

  it("records an unavailable WhatsApp channel as failed history", async () => {
    assignments = [assignment("a1", { id: "p1", name: "Ana", phone: "11999990001" })];
    evolutionConfigAvailable = false;

    const result = await queueScheduleMessagesForDepartment(department);

    expect(result).toMatchObject({ ok: true, queued: 0, skipped: 0, failed: 1, missingPhone: 0 });
    expect(insertedLogs[0]).toMatchObject({ status: "failed" });
  });
});
