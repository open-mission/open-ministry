import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { formatEventFullDate, formatEventTimeRange } from "@/lib/events";
import { verifyQueueEndpointAuth } from "@/lib/queue";
import { saveJobFile } from "@/lib/jobs/storage";
import { generateEventPlanPdfStream } from "@/lib/pdf/generator";
import { computePlanItemTimes } from "@/lib/plan-utils";

export async function GET() {
  return NextResponse.json({ error: "Método não permitido" }, { status: 405 });
}

type Payload = { jobId?: string; eventId?: string; organizationId?: string };

function readBuffer(stream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  return reader.read().then(async function pump({ done, value }): Promise<Buffer> {
    if (done) return Buffer.concat(chunks);
    if (value) chunks.push(value);
    return reader.read().then(pump);
  });
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const auth = await verifyQueueEndpointAuth(req, rawBody);
  if (!auth.ok) {
    return NextResponse.json(
      { error: `Assinatura de fila inválida (${auth.reason})` },
      { status: 401 },
    );
  }

  let payload: Payload;
  try {
    payload = (rawBody ? JSON.parse(rawBody) : {}) as Payload;
  } catch {
    return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
  }
  const { jobId, eventId, organizationId } = payload;
  if (!jobId || !eventId || !organizationId) {
    return NextResponse.json({ error: "jobId, eventId e organizationId são obrigatórios." }, { status: 400 });
  }

  try {
    const job = await db.query.backgroundJob.findFirst({
      where: and(
        eq(schema.backgroundJob.id, jobId),
        eq(schema.backgroundJob.organizationId, organizationId),
      ),
    });
    if (!job) return NextResponse.json({ error: "Job não encontrado." }, { status: 404 });

    const event = await db.query.event.findFirst({
      where: and(eq(schema.event.id, eventId), eq(schema.event.organizationId, organizationId)),
      with: { organization: true, planItems: true },
    });
    if (!event) return NextResponse.json({ error: "Evento não encontrado." }, { status: 404 });

    await db
      .update(schema.backgroundJob)
      .set({ status: "processing", startedAt: new Date(), progress: 10 })
      .where(and(eq(schema.backgroundJob.id, jobId), eq(schema.backgroundJob.organizationId, organizationId)));

    const { computedItems, totalPlanSeconds } = computePlanItemTimes(
      event.startsAt,
      event.planItems ?? [],
    );
    const stream = await generateEventPlanPdfStream({
      organizationName: event.organization.name,
      organizationLogo: event.organization.logo,
      eventTitle: event.title,
      kindLabel: event.kind,
      dateLabel: formatEventFullDate(event.startsAt),
      timeLabel: formatEventTimeRange(event.startsAt, event.endsAt),
      location: event.location,
      items: computedItems,
      totalPlannedSeconds: totalPlanSeconds,
    });
    const stored = await saveJobFile(jobId, await readBuffer(stream as unknown as ReadableStream<Uint8Array>));

    await db
      .update(schema.backgroundJob)
      .set({
        status: "completed",
        progress: 100,
        completedAt: new Date(),
        result: {
          downloadUrl: stored.fileUrl,
          fileName: `${jobId}.pdf`,
          storageProvider: stored.storageProvider,
          fileKey: stored.fileKey,
        },
      })
      .where(and(eq(schema.backgroundJob.id, jobId), eq(schema.backgroundJob.organizationId, organizationId)));

    return NextResponse.json({ ok: true, jobId, downloadUrl: stored.fileUrl ?? null });
  } catch (error) {
    await db
      .update(schema.backgroundJob)
      .set({
        status: "failed",
        error: error instanceof Error ? error.message : "Falha ao gerar PDF.",
      })
      .where(and(eq(schema.backgroundJob.id, jobId), eq(schema.backgroundJob.organizationId, organizationId)));
    return NextResponse.json({ error: "Falha ao gerar PDF." }, { status: 500 });
  }
}
