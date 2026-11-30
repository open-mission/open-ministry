import "server-only";

import { and, eq, type SQL } from "drizzle-orm";
import type { PlanPdfDocument, PlanPdfPort } from "@openministry/core";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { eventKindLabels, type EventKind } from "@/lib/event-options";
import { formatEventFullDate, formatEventTimeRange } from "@/lib/events";
import { generateEventPlanPdfStream } from "@/lib/pdf/generator";
import { computePlanItemTimes } from "@/lib/plan-utils";
import { isPublicShareValid, sanitizePublicItem } from "../../helpers";

async function findEventWithPlan(where: SQL | undefined) {
  return db.query.event.findFirst({
    where,
    with: {
      organization: true,
      planItems: {
        with: {
          person: true,
          song: true,
        },
        orderBy: (items, { asc }) => [asc(items.order), asc(items.createdAt)],
      },
    },
  });
}

type EventWithPlan = NonNullable<Awaited<ReturnType<typeof findEventWithPlan>>>;

async function renderEventRowToPdf(eventRow: EventWithPlan): Promise<PlanPdfDocument> {
  const { computedItems, totalPlanSeconds } = computePlanItemTimes(
    eventRow.startsAt,
    eventRow.planItems,
  );
  const kindLabel = eventKindLabels[eventRow.kind as EventKind] || "Culto ou Evento";
  const pdfStream = await generateEventPlanPdfStream({
    organizationName: eventRow.organization.name,
    organizationLogo: eventRow.organization.logo,
    eventTitle: eventRow.title,
    kindLabel,
    dateLabel: formatEventFullDate(eventRow.startsAt),
    timeLabel: formatEventTimeRange(eventRow.startsAt, eventRow.endsAt),
    location: eventRow.location,
    items: computedItems,
    totalPlannedSeconds: totalPlanSeconds,
  });

  const slug = eventRow.title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");

  return {
    stream: pdfStream as unknown as ReadableStream<Uint8Array>,
    filename: `cronograma-${slug || "evento"}.pdf`,
  };
}

export function createPlanPdfAdapter(): PlanPdfPort {
  return {
    async renderForEvent(organizationId, eventId) {
      const eventRow = await findEventWithPlan(
        and(
          eq(schema.event.id, eventId),
          eq(schema.event.organizationId, organizationId),
        ),
      );
      if (!eventRow) return null;
      return renderEventRowToPdf(eventRow);
    },

    async renderForShareToken(token, now) {
      const eventRow = await findEventWithPlan(
        and(
          eq(schema.event.publicShareToken, token),
          eq(schema.event.isPublicShareEnabled, true),
          eq(schema.event.publicShareAllowPdf, true),
        ),
      );
      if (!eventRow || !isPublicShareValid(eventRow.publicShareUpdatedAt, now)) {
        return null;
      }
      return renderEventRowToPdf({
        ...eventRow,
        planItems: eventRow.planItems.map(sanitizePublicItem),
      });
    },
  };
}
