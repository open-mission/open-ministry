import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { PUBLIC_SHARE_MAX_AGE_DAYS, type PublicPlan } from "@openministry/core";

const timeFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
});

/** Token-only access: active share, non-expired, and liturgical fields only (no PII or internal IDs). */
export async function findPublicPlanForToken(token: string, now: Date): Promise<PublicPlan | null> {
  if (!token || token.length < 16) return null;
  const rows = await db
    .select()
    .from(schema.event)
    .where(eq(schema.event.publicShareToken, token))
    .limit(1);
  const event = rows[0];
  if (!event || !event.isPublicShareEnabled) return null;
  if (event.publicShareUpdatedAt) {
    const expires = new Date(
      event.publicShareUpdatedAt.getTime() + PUBLIC_SHARE_MAX_AGE_DAYS * 24 * 60 * 60 * 1000,
    );
    if (expires.getTime() < now.getTime()) return null;
  }

  const org = await db
    .select({ name: schema.organization.name })
    .from(schema.organization)
    .where(eq(schema.organization.id, event.organizationId))
    .limit(1);
  const items = await db
    .select()
    .from(schema.eventPlanItem)
    .where(eq(schema.eventPlanItem.eventId, event.id))
    .orderBy(asc(schema.eventPlanItem.order));

  const personIds = [...new Set(items.map((item) => item.personId).filter(Boolean) as string[])];
  const songIds = [...new Set(items.map((item) => item.songId).filter(Boolean) as string[])];
  const people = personIds.length
    ? await db
        .select({ id: schema.person.id, name: schema.person.name })
        .from(schema.person)
        .where(
          and(
            eq(schema.person.organizationId, event.organizationId),
            inArray(schema.person.id, personIds),
          ),
        )
    : [];
  const songs = songIds.length
    ? await db
        .select({ id: schema.song.id, title: schema.song.title, tone: schema.song.tone })
        .from(schema.song)
        .where(
          and(
            eq(schema.song.organizationId, event.organizationId),
            inArray(schema.song.id, songIds),
          ),
        )
    : [];

  let cursor = event.startsAt.getTime();
  const safeItems = items.map((item) => {
    const start = new Date(cursor);
    cursor += item.type === "header" ? 0 : item.durationSeconds * 1000;
    const song = songs.find((row) => row.id === item.songId);
    const person = people.find((row) => row.id === item.personId);
    return {
      title: item.title,
      description: item.description,
      type: item.type as "header" | "item",
      durationSeconds: item.durationSeconds,
      startTime: timeFormatter.format(start),
      responsible: person?.name ?? item.customResponsible ?? null,
      songTitle: song?.title ?? null,
      songKey: song?.tone ?? null,
    };
  });

  return {
    organizationName: org[0]?.name ?? "",
    event: {
      title: event.title,
      description: event.description,
      location: event.location,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      allowPdf: event.publicShareAllowPdf,
    },
    items: safeItems,
  } satisfies PublicPlan;
}
