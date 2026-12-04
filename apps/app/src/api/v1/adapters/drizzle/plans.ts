import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  validationError,
  type PlanItemInput,
  type PlanItemRecord,
  type PlanRepositoryPort,
  type PlanTemplateRecord,
} from "@openministry/core";

import { findPublicPlanForToken } from "./plans-public";

async function assertPlanRefs(
  organizationId: string,
  personId: string | null | undefined,
  songId: string | null | undefined,
): Promise<void> {
  if (personId) {
    const rows = await db
      .select({ id: schema.person.id })
      .from(schema.person)
      .where(and(eq(schema.person.organizationId, organizationId), eq(schema.person.id, personId)))
      .limit(1);
    if (!rows[0]) throw validationError("Responsible does not belong to the active organization.");
  }
  if (songId) {
    const rows = await db
      .select({ id: schema.song.id })
      .from(schema.song)
      .where(and(eq(schema.song.organizationId, organizationId), eq(schema.song.id, songId)))
      .limit(1);
    if (!rows[0]) throw validationError("Song does not belong to the active organization.");
  }
}

const toItem = (
  row: typeof schema.eventPlanItem.$inferSelect,
  organizationId: string,
): PlanItemRecord => ({
  id: row.id,
  organizationId,
  eventId: row.eventId,
  sectionId: row.sectionId,
  type: row.type as PlanItemRecord["type"],
  title: row.title,
  description: row.description,
  passage: row.passage,
  passageNote: row.passageNote,
  durationSeconds: row.durationSeconds,
  order: row.order,
  personId: row.personId,
  customResponsible: row.customResponsible,
  songId: row.songId,
});

export function createDrizzlePlanRepository(): PlanRepositoryPort {
  async function ownedEvent(organizationId: string, eventId: string) {
    const rows = await db
      .select()
      .from(schema.event)
      .where(and(eq(schema.event.organizationId, organizationId), eq(schema.event.id, eventId)))
      .limit(1);
    return rows[0] ?? null;
  }

  return {
    async listItems(organizationId, eventId) {
      if (!(await ownedEvent(organizationId, eventId))) return [];
      const rows = await db
        .select()
        .from(schema.eventPlanItem)
        .where(eq(schema.eventPlanItem.eventId, eventId))
        .orderBy(asc(schema.eventPlanItem.order));
      return rows.map((row) => toItem(row, organizationId));
    },
    async findItem(organizationId, itemId) {
      const rows = await db
        .select()
        .from(schema.eventPlanItem)
        .innerJoin(schema.event, eq(schema.event.id, schema.eventPlanItem.eventId))
        .where(and(eq(schema.event.organizationId, organizationId), eq(schema.eventPlanItem.id, itemId)))
        .limit(1);
      return rows[0] ? toItem(rows[0].event_plan_item, organizationId) : null;
    },
    async createItem(organizationId, eventId, input: PlanItemInput) {
      const event = await ownedEvent(organizationId, eventId);
      if (!event) throw new Error("Event not found in organization.");
      await assertPlanRefs(organizationId, input.personId, input.songId);
      const rows = await db
        .select({ order: schema.eventPlanItem.order })
        .from(schema.eventPlanItem)
        .where(eq(schema.eventPlanItem.eventId, eventId));
      const next = Math.max(-1, ...rows.map((row) => row.order)) + 1;
      const id = crypto.randomUUID();
      await db.insert(schema.eventPlanItem).values({
        id,
        eventId,
        sectionId: input.sectionId ?? null,
        type: input.type,
        title: input.title,
        description: input.description ?? null,
        passage: input.passage ?? null,
        passageNote: input.passageNote ?? null,
        durationSeconds: input.durationSeconds ?? 0,
        order: next,
        personId: input.personId ?? null,
        customResponsible: input.customResponsible ?? null,
        songId: input.songId ?? null,
      });
      return {
        id,
        organizationId,
        eventId,
        sectionId: input.sectionId ?? null,
        type: input.type,
        title: input.title,
        description: input.description ?? null,
        passage: input.passage ?? null,
        passageNote: input.passageNote ?? null,
        durationSeconds: input.durationSeconds ?? 0,
        order: next,
        personId: input.personId ?? null,
        customResponsible: input.customResponsible ?? null,
        songId: input.songId ?? null,
      };
    },
    async updateItem(organizationId, itemId, patch) {
      const existing = await this.findItem(organizationId, itemId);
      if (!existing) throw new Error("Plan item not found in organization.");
      await assertPlanRefs(organizationId, patch.personId, patch.songId);
      await db
        .update(schema.eventPlanItem)
        .set({
          ...(patch.title ? { title: patch.title } : {}),
          ...(patch.description !== undefined ? { description: patch.description ?? null } : {}),
          ...(patch.passage !== undefined ? { passage: patch.passage ?? null } : {}),
          ...(patch.passageNote !== undefined ? { passageNote: patch.passageNote ?? null } : {}),
          ...(patch.durationSeconds !== undefined ? { durationSeconds: patch.durationSeconds } : {}),
          ...(patch.customResponsible !== undefined
            ? { customResponsible: patch.customResponsible ?? null }
            : {}),
        })
        .where(
          and(
            eq(schema.eventPlanItem.id, itemId),
            inArray(
              schema.eventPlanItem.eventId,
              db
                .select({ id: schema.event.id })
                .from(schema.event)
                .where(eq(schema.event.organizationId, organizationId)),
            ),
          ),
        );
      return { ...existing, ...patch } as PlanItemRecord;
    },
    async removeItem(organizationId, itemId) {
      if (!(await this.findItem(organizationId, itemId))) return;
      await db.delete(schema.eventPlanItem).where(eq(schema.eventPlanItem.id, itemId));
    },
    async reorder(organizationId, eventId, orderedIds) {
      if (!orderedIds.length || !(await ownedEvent(organizationId, eventId))) return;
      const rows = await db
        .select({ id: schema.eventPlanItem.id })
        .from(schema.eventPlanItem)
        .where(
          and(eq(schema.eventPlanItem.eventId, eventId), inArray(schema.eventPlanItem.id, [...orderedIds])),
        );
      const allowed = new Set(rows.map((row) => row.id));
      for (const [index, id] of orderedIds.entries()) {
        if (!allowed.has(id)) continue;
        await db
          .update(schema.eventPlanItem)
          .set({ order: index })
          .where(eq(schema.eventPlanItem.id, id));
      }
    },
    async replaceAll(organizationId, eventId, items) {
      if (!(await ownedEvent(organizationId, eventId))) return;
      for (const item of items) await assertPlanRefs(organizationId, item.personId, item.songId);
      await db.delete(schema.eventPlanItem).where(eq(schema.eventPlanItem.eventId, eventId));
      for (const [index, input] of items.entries()) {
        await db.insert(schema.eventPlanItem).values({
          id: crypto.randomUUID(),
          eventId,
          sectionId: input.sectionId ?? null,
          type: input.type,
          title: input.title,
          description: input.description ?? null,
          passage: input.passage ?? null,
          passageNote: input.passageNote ?? null,
          durationSeconds: input.durationSeconds ?? 0,
          order: index,
          personId: null,
          customResponsible: input.customResponsible ?? null,
          songId: input.songId ?? null,
        });
      }
    },
    async listTemplates(organizationId) {
      const rows = await db
        .select()
        .from(schema.planTemplate)
        .where(eq(schema.planTemplate.organizationId, organizationId));
      return rows.map(
        (row): PlanTemplateRecord => ({
          id: row.id,
          organizationId: row.organizationId,
          name: row.name,
          items: row.items.map((item) => ({
            ...item,
            description: item.description ?? undefined,
          })),
        }),
      );
    },
    async saveTemplate(organizationId, name, items) {
      const id = crypto.randomUUID();
      await db.insert(schema.planTemplate).values({
        id,
        organizationId,
        name,
        items: [...items] as typeof schema.planTemplate.$inferSelect["items"],
      });
      return { id, organizationId, name, items };
    },
    async removeTemplate(organizationId, templateId) {
      await db
        .delete(schema.planTemplate)
        .where(
          and(
            eq(schema.planTemplate.organizationId, organizationId),
            eq(schema.planTemplate.id, templateId),
          ),
        );
    },
    async setShare(organizationId, eventId, input) {
      const event = await ownedEvent(organizationId, eventId);
      if (!event) throw new Error("Event not found in organization.");
      const token = input.regenerate || !event.publicShareToken
        ? crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "")
        : event.publicShareToken;
      await db
        .update(schema.event)
        .set({
          isPublicShareEnabled: input.enabled,
          publicShareAllowPdf: input.allowPdf,
          publicShareToken: token,
          publicShareUpdatedAt: input.enabled ? new Date() : event.publicShareUpdatedAt,
        })
        .where(and(eq(schema.event.id, eventId), eq(schema.event.organizationId, organizationId)));
      return { token, enabled: input.enabled, allowPdf: input.allowPdf };
    },
    async findPublicPlan(token, now) {
      return findPublicPlanForToken(token, now);
    },
  };
}
