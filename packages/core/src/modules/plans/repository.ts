import { randomBytes } from "node:crypto";

import type { ClockPort } from "../../shared/clock";
import type { PlanItemInput } from "./schemas";
import type {
  PlanItemRecord,
  PlanRepositoryPort,
  PlanTemplateRecord,
  PublicPlan,
} from "./ports";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };
export const PUBLIC_SHARE_MAX_AGE_DAYS = 365;

export function createInMemoryPlanRepository(
  clock: ClockPort,
  seed: { publicPlans?: Readonly<Record<string, PublicPlan>> } = {},
): PlanRepositoryPort {
  void clock;
  const items: Mutable<PlanItemRecord>[] = [];
  const templates: Mutable<PlanTemplateRecord>[] = [];
  const shares = new Map<string, { enabled: boolean; allowPdf: boolean; token: string | null; updatedAt: Date | null }>();
  let sequence = 0;
  const key = (organizationId: string, eventId: string) => `${organizationId}:${eventId}`;

  const toRecord = (organizationId: string, eventId: string, input: PlanItemInput): Mutable<PlanItemRecord> => ({
    id: input.id ?? `item-${++sequence}`,
    organizationId,
    eventId,
    sectionId: input.sectionId ?? null,
    type: input.type,
    title: input.title,
    description: input.description ?? null,
    passage: input.passage ?? null,
    passageNote: input.passageNote ?? null,
    durationSeconds: input.durationSeconds ?? 0,
    order: input.order ?? 0,
    personId: input.personId ?? null,
    customResponsible: input.customResponsible ?? null,
    songId: input.songId ?? null,
  });

  return {
    async listItems(organizationId, eventId) {
      return items
        .filter((item) => item.organizationId === organizationId && item.eventId === eventId)
        .sort((a, b) => a.order - b.order)
        .map((item) => ({ ...item }));
    },
    async findItem(organizationId, itemId) {
      const item = items.find((row) => row.organizationId === organizationId && row.id === itemId);
      return item ? { ...item } : null;
    },
    async createItem(organizationId, eventId, input) {
      const next = Math.max(-1, ...items.filter((i) => i.eventId === eventId).map((i) => i.order)) + 1;
      const record = toRecord(organizationId, eventId, { ...input, order: next });
      items.push(record);
      return { ...record };
    },
    async updateItem(organizationId, itemId, patch) {
      const item = items.find((row) => row.organizationId === organizationId && row.id === itemId);
      if (!item) throw new Error("Plan item not found.");
      Object.assign(item, patch);
      return { ...item };
    },
    async removeItem(organizationId, itemId) {
      const index = items.findIndex((row) => row.organizationId === organizationId && row.id === itemId);
      if (index >= 0) items.splice(index, 1);
    },
    async reorder(organizationId, eventId, orderedIds) {
      if (!orderedIds.length) return;
      for (const [index, id] of orderedIds.entries()) {
        const item = items.find(
          (row) => row.organizationId === organizationId && row.eventId === eventId && row.id === id,
        );
        if (item) item.order = index;
      }
    },
    async replaceAll(organizationId, eventId, next) {
      for (let index = items.length - 1; index >= 0; index -= 1) {
        if (items[index].organizationId === organizationId && items[index].eventId === eventId) {
          items.splice(index, 1);
        }
      }
      next.forEach((input, index) => items.push(toRecord(organizationId, eventId, { ...input, order: index })));
    },
    async listTemplates(organizationId) {
      return templates.filter((row) => row.organizationId === organizationId).map((row) => ({ ...row }));
    },
    async saveTemplate(organizationId, name, next) {
      const record: PlanTemplateRecord = {
        id: `template-${++sequence}`,
        organizationId,
        name,
        items: next,
      };
      templates.push(record);
      return { ...record };
    },
    async removeTemplate(organizationId, templateId) {
      const index = templates.findIndex(
        (row) => row.organizationId === organizationId && row.id === templateId,
      );
      if (index >= 0) templates.splice(index, 1);
    },
    async setShare(organizationId, eventId, input) {
      const id = key(organizationId, eventId);
      const current = shares.get(id) ?? { enabled: false, allowPdf: true, token: null, updatedAt: null };
      const token = input.regenerate || !current.token
        ? randomBytes(32).toString("base64url")
        : current.token;
      const next = {
        enabled: input.enabled,
        allowPdf: input.allowPdf,
        token,
        updatedAt: input.enabled ? clock.now() : current.updatedAt,
      };
      shares.set(id, next);
      return { token, enabled: next.enabled, allowPdf: next.allowPdf };
    },
    async findPublicPlan(token, now) {
      void now;
      return seed.publicPlans?.[token] ?? null;
    },
  };
}
