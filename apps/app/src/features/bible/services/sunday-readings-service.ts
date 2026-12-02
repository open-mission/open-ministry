import "server-only";

import { and, asc, eq, gte, lte, ne } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  buildSundayReadings,
  type SundayReading,
} from "@/features/bible/lib/scripture-readings";

export type SundayReadings = {
  event: {
    id: string;
    title: string;
    startsAt: Date;
  } | null;
  readings: SundayReading[];
};

const HORIZON_DAYS = 8;

/**
 * Próximo culto (não ensaio) e as passagens bíblicas que o cronograma dele
 * registra.
 *
 * Enquanto não houver coluna dedicada, a passagem é reconhecida a partir do
 * título/descrição do item do cronograma — ver
 * `features/bible/lib/scripture-readings.ts`. Sem item reconhecido o retorno é
 * `readings: []` e o cartão mostra estado vazio, nunca referência inventada.
 */
export async function getSundayReadings(
  organizationId: string,
  now: Date = new Date(),
): Promise<SundayReadings> {
  const horizon = new Date(now.getTime() + HORIZON_DAYS * 24 * 60 * 60 * 1000);

  const event = await db.query.event.findFirst({
    where: and(
      eq(schema.event.organizationId, organizationId),
      ne(schema.event.kind, "rehearsal"),
      gte(schema.event.startsAt, now),
      lte(schema.event.startsAt, horizon),
    ),
    orderBy: (events, { asc: ascending }) => [ascending(events.startsAt)],
    columns: { id: true, title: true, startsAt: true },
    with: {
      planItems: {
        columns: { id: true, title: true, description: true, order: true },
        orderBy: (items) => [asc(items.order), asc(items.createdAt)],
      },
    },
  });

  if (!event) {
    return { event: null, readings: [] };
  }

  return {
    event: { id: event.id, title: event.title, startsAt: event.startsAt },
    readings: buildSundayReadings(event.planItems),
  };
}

/** Rótulo curto e estável (renderizado no servidor) para o cabeçalho do cartão. */
export function formatSundayLabel(startsAt: Date): string {
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    timeZone: "America/Sao_Paulo",
  }).format(startsAt);

  return formatted.replace(/\.$/, "").replace(/\s+/g, " ");
}