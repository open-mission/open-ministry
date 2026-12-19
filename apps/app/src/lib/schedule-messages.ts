import "server-only";

import { randomUUID } from "node:crypto";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { after } from "next/server";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { sendEvolutionTextMessage } from "@/lib/evolution-api";
import { formatEventFullDate, formatEventTime } from "@/lib/events-pure";
import { renderOrganizationMessageText } from "@/lib/message-templates-server";
import {
  buildWhatsAppMessageText,
  getOrganizationEvolutionConfig,
} from "@/lib/notification-service";
import { enqueueNotificationJob, type NotificationJob } from "@/lib/queue";

/**
 * Espaçamento entre mensagens de uma mesma escala. O WhatsApp penaliza rajadas
 * (risco de banimento), então cada envio fica em um horário próprio na fila.
 */
export const SCHEDULE_MESSAGE_SPACING_SECONDS = 25;

/** Tempo de "digitando" antes de cada envio. */
export const SCHEDULE_MESSAGE_TYPING_MS = 1800;

/** Identifica o lote de mensagens de uma escala; base também da deduplicação. */
export function scheduleMessageBatchId(eventId: string): string {
  return `assignment:${eventId}`;
}

export type QueueScheduleMessagesResult =
  | {
      ok: true;
      queued: number;
      skipped: number;
      failed: number;
      missingPhone: number;
      batchId: string;
    }
  | { ok: false; error: string };

type Recipient = {
  personId: string;
  userId: string | null;
  name: string;
  phone: string | null;
  functions: string[];
};

/**
 * Enfileira a mensagem de escala de cada pessoa do departamento que ainda não
 * recebeu (nem tem envio pendente) para este evento.
 *
 * - Uma mensagem por pessoa, mesmo com várias funções (funções são agrupadas).
 * - Pessoas sem telefone recebem um registro failed, sem tentativa de envio.
 * - A mensagem é gravada em `whatsapp_message_log` antes de entrar na fila.
 */
export async function queueScheduleMessagesForDepartment({
  organizationId,
  churchName,
  event,
  departmentId,
  departmentName,
  actorId,
  personIds,
  mode = "pending",
}: {
  organizationId: string;
  churchName: string;
  event: { id: string; title: string; startsAt: Date };
  departmentId: string;
  departmentName: string;
  actorId: string | null;
  personIds?: readonly string[];
  mode?: "pending" | "all";
}): Promise<QueueScheduleMessagesResult> {
  const scheduleRow = await db.query.schedule.findFirst({
    where: eq(schema.schedule.eventId, event.id),
    columns: { id: true },
  });

  if (!scheduleRow) {
    return { ok: false, error: "Este evento ainda não tem escala para enviar." };
  }

  const assignments = await db.query.scheduleAssignment.findMany({
    where: and(
      eq(schema.scheduleAssignment.scheduleId, scheduleRow.id),
      eq(schema.scheduleAssignment.departmentId, departmentId),
    ),
    with: {
      person: {
        columns: {
          id: true,
          name: true,
          phone: true,
          email: true,
          userId: true,
        },
        with: { user: { columns: { phone: true } } },
      },
      function: { columns: { name: true } },
    },
  });

  const byPerson = new Map<string, Recipient>();
  for (const assignment of assignments) {
    const person = assignment.person;
    const phone = person.phone?.trim() || person.user?.phone?.trim() || null;
    const existing = byPerson.get(person.id);
    if (existing) {
      existing.functions.push(assignment.function.name);
      continue;
    }
    byPerson.set(person.id, {
      personId: person.id,
      userId: person.userId ?? null,
      name: person.name,
      phone,
      functions: [assignment.function.name],
    });
  }

  const recipients = [...byPerson.values()].filter(
    (recipient) => !personIds || personIds.includes(recipient.personId),
  );
  const peopleCount = recipients.length;

  if (recipients.length === 0) {
    return {
      ok: true,
      queued: 0,
      skipped: peopleCount,
      failed: 0,
      missingPhone: 0,
      batchId: scheduleMessageBatchId(event.id),
    };
  }

  const batchId = scheduleMessageBatchId(event.id);

  // Já enviado ou na fila para este evento: não duplica.
  const existingLogs = await db.query.whatsappMessageLog.findMany({
    where: and(
      eq(schema.whatsappMessageLog.organizationId, organizationId),
      eq(schema.whatsappMessageLog.batchId, batchId),
      eq(schema.whatsappMessageLog.type, "assignment"),
      inArray(
        schema.whatsappMessageLog.personId,
        recipients.map((recipient) => recipient.personId),
      ),
      or(
        ...(mode === "all"
          ? []
          : [
              eq(schema.whatsappMessageLog.status, "sent"),
              eq(schema.whatsappMessageLog.status, "delivered"),
              eq(schema.whatsappMessageLog.status, "read"),
            ]),
        eq(schema.whatsappMessageLog.status, "pending"),
        eq(schema.whatsappMessageLog.status, "sending"),
      ),
    ),
    columns: { personId: true, status: true },
  });
  const alreadyQueued = new Set(
    existingLogs
      .filter((log) =>
        mode === "all"
          ? log.status === "pending" || log.status === "sending"
          : ["sent", "delivered", "read", "pending", "sending"].includes(log.status),
      )
      .map((log) => log.personId)
      .filter(Boolean) as string[],
  );

  const pending = recipients.filter(
    (recipient) => !alreadyQueued.has(recipient.personId),
  );

  if (pending.length === 0) {
    return {
      ok: true,
      queued: 0,
      skipped: peopleCount,
      failed: 0,
      missingPhone: 0,
      batchId,
    };
  }

  const { config } = await getOrganizationEvolutionConfig(organizationId);
  const eventDate = formatEventFullDate(event.startsAt);
  const eventTime = formatEventTime(event.startsAt);
  const href = `/events/${event.id}`;

  let queued = 0;
  let failed = 0;
  let missingPhone = 0;

  for (const [index, recipient] of pending.entries()) {
    const functionName = `${departmentName} - ${recipient.functions.join(" / ")}`;
    const variables = {
      name: recipient.name,
      church_name: churchName,
      link: href,
      event_title: event.title,
      function_name: functionName,
      event_date: eventDate,
      event_time: eventTime,
      title: `Você foi escalado em ${event.title}`,
      body: `${departmentName} · ${recipient.functions.join(" / ")} · ${eventDate} às ${eventTime}`,
      church_phone: config?.instanceName || "",
      whatsapp_name: config?.instanceName || "",
    };

    let text: string;
    try {
      text = await renderOrganizationMessageText({
        organizationId,
        type: "assignment",
        variables,
      });
    } catch {
      text = buildWhatsAppMessageText("assignment", {
        name: recipient.name,
        churchName,
        title: variables.title,
        body: variables.body,
        href,
        metadata: {
          eventTitle: event.title,
          functionName,
          eventDate,
          eventTime,
          link: href,
        },
      });
    }

    const logId = randomUUID();
    const lastError = !recipient.phone
      ? "Esta pessoa n\u00e3o tem n\u00famero de telefone cadastrado."
      : !config
        ? "O WhatsApp da igreja est\u00e1 inativo ou indispon\u00edvel."
        : null;
    try {
      await db.insert(schema.whatsappMessageLog).values({
        id: logId,
        organizationId,
        batchId,
        type: "assignment",
        recipientPhone: recipient.phone ?? "",
        recipientName: recipient.name,
        personId: recipient.personId,
        userId: recipient.userId,
        content: text,
        status: lastError ? "failed" : "pending",
        attempts: 0,
        lastError,
      });
    } catch (error) {
      console.error("Falha ao salvar log da mensagem de escala:", error);
      failed += 1;
      continue;
    }

    if (lastError || !config || !recipient.phone) {
      failed += 1;
      if (!recipient.phone) missingPhone += 1;
      continue;
    }

    const job: NotificationJob = {
      whatsappLogId: logId,
      batchId,
      organizationId,
      type: "assignment",
      recipientPhone: recipient.phone,
      recipientName: recipient.name,
      userId: recipient.userId,
      personId: recipient.personId,
      title: variables.title,
      href,
      metadata: {
        churchName,
        eventTitle: event.title,
        functionName,
        eventDate,
        eventTime,
        link: href,
        text,
        typingDelayMs: SCHEDULE_MESSAGE_TYPING_MS,
        actorId,
      },
    };

    // Cada mensagem sai no seu próprio horário: 8s, 16s, 24s...
    const delaySeconds = index * SCHEDULE_MESSAGE_SPACING_SECONDS;

    try {
      await enqueueNotificationJob(
        job,
        async (payload) => {
          after(async () => {
            await dispatchScheduleMessage({ payload, config, text, logId });
          });
        },
        { delaySeconds },
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Queue enqueue failed.";
      await db
        .update(schema.whatsappMessageLog)
        .set({ status: "failed", lastError: message })
        .where(eq(schema.whatsappMessageLog.id, logId));
      console.error("Falha ao enfileirar mensagem de escala:", error);
      failed += 1;
      continue;
    }

    queued += 1;
  }

  return {
    ok: true,
    queued,
    skipped: peopleCount - queued - failed,
    failed,
    missingPhone,
    batchId,
  };
}

async function dispatchScheduleMessage({
  payload,
  config,
  text,
  logId,
}: {
  payload: NotificationJob;
  config: NonNullable<Awaited<ReturnType<typeof getOrganizationEvolutionConfig>>["config"]>;
  text: string;
  logId: string;
}): Promise<void> {
  const target = payload.recipientPhone;
  if (!target) return;
  try {
    const claimed = await db
      .update(schema.whatsappMessageLog)
      .set({
        status: "sending",
        attempts: sql`${schema.whatsappMessageLog.attempts} + 1`,
      })
      .where(
        and(
          eq(schema.whatsappMessageLog.id, logId),
          eq(schema.whatsappMessageLog.organizationId, payload.organizationId),
          eq(schema.whatsappMessageLog.status, "pending"),
        ),
      )
      .returning({ id: schema.whatsappMessageLog.id });
    if (claimed.length === 0) return;

    const result = await sendEvolutionTextMessage({
      config,
      to: target,
      text,
      typingDelayMs: SCHEDULE_MESSAGE_TYPING_MS,
    });

    await db
      .update(schema.whatsappMessageLog)
      .set(
        result.ok
          ? {
              status: "sent",
              evolutionMessageId: result.messageId ?? null,
              sentAt: new Date(),
              lastError: null,
            }
          : {
              status: "failed",
              lastError: result.error || "Falha no envio via Evolution API",
            },
      )
      .where(eq(schema.whatsappMessageLog.id, logId));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro desconhecido";
    await db
      .update(schema.whatsappMessageLog)
      .set({ status: "failed", lastError: message })
      .where(eq(schema.whatsappMessageLog.id, logId));
    console.error("Falha ao enviar mensagem automática de escala:", error);
  }
}
