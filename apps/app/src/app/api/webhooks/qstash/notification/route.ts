import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { verifyQueueEndpointAuth, type NotificationJob } from "@/lib/queue";
import {
  getOrganizationEvolutionConfig,
  buildWhatsAppMessageText,
} from "@/lib/notification-service";
import { sendEvolutionTextMessage } from "@/lib/evolution-api";

export async function POST(req: Request) {
  let assignmentLog: { id: string; organizationId: string } | null = null;
  let qstashRetryCount = 0;
  try {
    const rawBody = await req.text();

    // Falhe fechado: sem assinatura válida (ou CRON_SECRET) o endpoint não
    // dispara mensagens — evita envio de WhatsApp não autenticado.
    const auth = await verifyQueueEndpointAuth(req, rawBody);
    if (!auth.ok) {
      return NextResponse.json(
        { error: `Assinatura QStash inválida (${auth.reason})` },
        { status: 401 },
      );
    }

    const job = JSON.parse(rawBody) as NotificationJob;

    if (!job.organizationId || !job.recipientPhone) {
      return NextResponse.json(
        { error: "Payload incompleto: organizationId e recipientPhone são obrigatórios." },
        { status: 400 },
      );
    }

    // Assignment jobs are tied to a durable log. Claim it atomically before
    // looking up configuration or sending so QStash retries cannot duplicate
    // a successful send (or revive a failed attempt after a manual retry).
    if (job.type === "assignment" && job.whatsappLogId) {
      const parsedRetryCount = Number(req.headers.get("upstash-retried"));
      qstashRetryCount = Number.isInteger(parsedRetryCount) && parsedRetryCount > 0
        ? parsedRetryCount
        : 0;
      const [claimed] = await db
        .update(schema.whatsappMessageLog)
        .set({
          status: "sending",
          attempts: sql`${schema.whatsappMessageLog.attempts} + 1`,
        })
        .where(and(
          eq(schema.whatsappMessageLog.id, job.whatsappLogId),
          eq(schema.whatsappMessageLog.organizationId, job.organizationId),
          eq(schema.whatsappMessageLog.type, "assignment"),
          eq(schema.whatsappMessageLog.status, "pending"),
        ))
        .returning({ id: schema.whatsappMessageLog.id });

      if (!claimed) {
        return NextResponse.json({ success: true, skipped: true });
      }
      assignmentLog = { id: job.whatsappLogId, organizationId: job.organizationId };
    }

    const { config } = await getOrganizationEvolutionConfig(job.organizationId);
    if (!config) {
      if (job.type === "assignment" && job.whatsappLogId) {
        await db
          .update(schema.whatsappMessageLog)
          .set({
            status: qstashRetryCount >= 3 ? "failed" : "pending",
            lastError: "Canal do WhatsApp inativo ou não configurado.",
          })
          .where(and(
            eq(schema.whatsappMessageLog.id, job.whatsappLogId),
            eq(schema.whatsappMessageLog.organizationId, job.organizationId),
            eq(schema.whatsappMessageLog.status, "sending"),
          ));
        return NextResponse.json(
          { error: "Canal do WhatsApp inativo ou não configurado." },
          { status: 502 },
        );
      }
      return NextResponse.json(
        { message: "Canal do WhatsApp inativo ou não configurado." },
        { status: 200 },
      );
    }

    const text =
      (job.metadata?.text as string) ||
      buildWhatsAppMessageText(job.type, {
        name: job.recipientName || "Membro",
        churchName: (job.metadata?.churchName as string) || "Igreja",
        title: job.title,
        body: job.body,
        href: job.href,
        metadata: job.metadata,
      });

    const typingDelayMs =
      typeof job.metadata?.typingDelayMs === "number"
        ? job.metadata.typingDelayMs
        : 0;

    const result = await sendEvolutionTextMessage({
      config,
      to: job.recipientPhone,
      text,
      typingDelayMs,
    });

    if (job.whatsappLogId && job.type !== "assignment") {
      if (!result.ok) {
        await db
          .update(schema.whatsappMessageLog)
          .set({
            status: "failed",
            lastError: result.error || "Falha no disparo via QStash",
            attempts: sql`${schema.whatsappMessageLog.attempts} + 1`,
          })
          .where(eq(schema.whatsappMessageLog.id, job.whatsappLogId));
      } else {
        await db
          .update(schema.whatsappMessageLog)
          .set({
            status: "sent",
            evolutionMessageId: result.messageId ?? null,
            sentAt: new Date(),
            lastError: null,
            attempts: sql`${schema.whatsappMessageLog.attempts} + 1`,
          })
          .where(eq(schema.whatsappMessageLog.id, job.whatsappLogId));
      }
    }

    if (assignmentLog) {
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
                status: qstashRetryCount >= 3 ? "failed" : "pending",
                lastError: result.error || "Falha no disparo via QStash",
              },
        )
        .where(and(
          eq(schema.whatsappMessageLog.id, assignmentLog.id),
          eq(schema.whatsappMessageLog.organizationId, assignmentLog.organizationId),
          eq(schema.whatsappMessageLog.status, "sending"),
        ));
    }

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: 502 },
      );
    }

    return NextResponse.json({
      success: true,
      messageId: result.messageId,
    });
  } catch (error) {
    console.error("Erro no processamento do webhook QStash:", error);
    if (assignmentLog) {
      try {
        await db
          .update(schema.whatsappMessageLog)
          .set({
            status: qstashRetryCount >= 3 ? "failed" : "pending",
            lastError: error instanceof Error ? error.message : "Erro interno no processamento da mensagem.",
          })
          .where(and(
            eq(schema.whatsappMessageLog.id, assignmentLog.id),
            eq(schema.whatsappMessageLog.organizationId, assignmentLog.organizationId),
            eq(schema.whatsappMessageLog.status, "sending"),
          ));
      } catch (persistError) {
        console.error("Erro ao atualizar o log da mensagem:", persistError);
      }
    }
    return NextResponse.json(
      { error: "Erro interno no processamento da mensagem." },
      { status: 500 },
    );
  }
}
