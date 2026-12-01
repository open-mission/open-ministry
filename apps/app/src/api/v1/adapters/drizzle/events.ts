import "server-only";

import { and, desc, eq, gte, ilike, inArray, lte } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { validationError, type EventInput, type EventRecord, type EventRepositoryPort } from "@openministry/core";
import { escapeLikePattern } from "../../helpers";

function toEvent(
  row: typeof schema.event.$inferSelect,
  departmentIds: readonly string[],
): EventRecord {
  return {
    id: row.id,
    organizationId: row.organizationId,
    seriesId: row.seriesId,
    title: row.title,
    description: row.description,
    kind: row.kind as EventRecord["kind"],
    location: row.location,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    recurrence: row.recurrence ?? "none",
    recurrenceInterval: row.recurrenceInterval ?? 1,
    recurrenceEndsAt: row.recurrenceEndsAt,
    isOverride: row.isOverride,
    isPublicShareEnabled: row.isPublicShareEnabled,
    publicShareToken: row.publicShareToken,
    publicShareAllowPdf: row.publicShareAllowPdf,
    publicShareUpdatedAt: row.publicShareUpdatedAt,
    departmentIds,
  };
}

async function assertDepartmentsInOrganization(
  organizationId: string,
  departmentIds: readonly string[],
): Promise<void> {
  if (!departmentIds.length) return;
  const rows = await db
    .select({ id: schema.department.id })
    .from(schema.department)
    .where(
      and(
        eq(schema.department.organizationId, organizationId),
        inArray(schema.department.id, [...departmentIds]),
      ),
    );
  if (rows.length !== new Set(departmentIds).size) {
    throw validationError("Department does not belong to the active organization.");
  }
}

export function createDrizzleEventRepository(): EventRepositoryPort {
  async function departmentsFor(organizationId: string, eventId: string): Promise<readonly string[]> {
    const rows = await db
      .select({ departmentId: schema.eventDepartment.departmentId })
      .from(schema.eventDepartment)
      .innerJoin(schema.department, eq(schema.department.id, schema.eventDepartment.departmentId))
      .where(
        and(
          eq(schema.eventDepartment.eventId, eventId),
          eq(schema.department.organizationId, organizationId),
        ),
      );
    return rows.map((row) => row.departmentId);
  }

  async function find(organizationId: string, eventId: string): Promise<EventRecord | null> {
    const rows = await db
      .select()
      .from(schema.event)
      .where(and(eq(schema.event.organizationId, organizationId), eq(schema.event.id, eventId)))
      .limit(1);
    if (!rows[0]) return null;
    return toEvent(rows[0], await departmentsFor(organizationId, eventId));
  }

  return {
    async list(organizationId, filter) {
      const conditions = [eq(schema.event.organizationId, organizationId)];
      if (filter.from) conditions.push(gte(schema.event.endsAt, filter.from));
      if (filter.to) conditions.push(lte(schema.event.startsAt, filter.to));
      if (filter.kind) conditions.push(eq(schema.event.kind, filter.kind));
      if (filter.search) {
        conditions.push(ilike(schema.event.title, `%${escapeLikePattern(filter.search)}%`));
      }
      let ids: string[] | undefined;
      if (filter.departmentId) {
        const rows = await db
          .select({ eventId: schema.eventDepartment.eventId })
          .from(schema.eventDepartment)
          .innerJoin(schema.department, eq(schema.department.id, schema.eventDepartment.departmentId))
          .where(
            and(
              eq(schema.department.organizationId, organizationId),
              eq(schema.eventDepartment.departmentId, filter.departmentId),
            ),
          );
        ids = rows.map((row) => row.eventId);
        if (ids.length === 0) {
          return {
            items: [],
            meta: { page: filter.page, limit: filter.limit, total: 0, totalPages: 1, hasNext: false },
          };
        }
        conditions.push(inArray(schema.event.id, ids));
      }
      const where = and(...conditions);
      const total = await db.$count(schema.event, where);
      const rows = await db
        .select()
        .from(schema.event)
        .where(where)
        .orderBy(desc(schema.event.startsAt))
        .limit(filter.limit)
        .offset((filter.page - 1) * filter.limit);
      const items = await Promise.all(
        rows.map(async (row) => toEvent(row, await departmentsFor(organizationId, row.id))),
      );
      return {
        items,
        meta: {
          page: filter.page,
          limit: filter.limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / filter.limit)),
          hasNext: filter.page * filter.limit < total,
        },
      };
    },
    findById: find,
    async listFunctionRequirements(organizationId, eventId) {
      const row = await db.query.event.findFirst({
        where: and(eq(schema.event.id, eventId), eq(schema.event.organizationId, organizationId)),
        columns: { id: true },
        with: { functions: { columns: { departmentId: true, functionId: true } } },
      });
      return (
        row?.functions.map((item) => ({
          departmentId: item.departmentId,
          functionId: item.functionId,
        })) ?? []
      );
    },
    async listBySeries(organizationId, seriesId) {
      const rows = await db
        .select()
        .from(schema.event)
        .where(
          and(eq(schema.event.organizationId, organizationId), eq(schema.event.seriesId, seriesId)),
        );
      return Promise.all(
        rows.map(async (row) => toEvent(row, await departmentsFor(organizationId, row.id))),
      );
    },
    async create(organizationId, input: EventInput) {
      await assertDepartmentsInOrganization(organizationId, input.departmentIds);
      const id = crypto.randomUUID();
      await db.insert(schema.event).values({
        id,
        organizationId,
        seriesId: input.recurrence === "none" ? null : crypto.randomUUID(),
        title: input.title,
        description: input.description ?? null,
        kind: input.kind,
        location: input.location ?? null,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        recurrence: input.recurrence,
        recurrenceInterval: input.recurrenceInterval,
        recurrenceEndsAt: input.recurrenceEndsAt ?? null,
      });
      for (const departmentId of input.departmentIds) {
        await db
          .insert(schema.eventDepartment)
          .values({ id: crypto.randomUUID(), eventId: id, departmentId });
      }
      const created = await find(organizationId, id);
      if (!created) throw new Error("Failed to create event.");
      return created;
    },
    async update(organizationId, eventId, patch) {
      if (patch.departmentIds) {
        await assertDepartmentsInOrganization(organizationId, patch.departmentIds);
        await db
          .delete(schema.eventDepartment)
          .where(eq(schema.eventDepartment.eventId, eventId));
        for (const departmentId of patch.departmentIds) {
          await db.insert(schema.eventDepartment).values({
            id: crypto.randomUUID(),
            eventId,
            departmentId,
          });
        }
      }
      await db
        .update(schema.event)
        .set({
          ...(patch.title ? { title: patch.title } : {}),
          ...(patch.description !== undefined ? { description: patch.description ?? null } : {}),
          ...(patch.startsAt ? { startsAt: patch.startsAt } : {}),
          ...(patch.endsAt ? { endsAt: patch.endsAt } : {}),
          ...(patch.location !== undefined ? { location: patch.location ?? null } : {}),
        })
        .where(and(eq(schema.event.organizationId, organizationId), eq(schema.event.id, eventId)));
      const updated = await find(organizationId, eventId);
      if (!updated) throw new Error("Event not found.");
      return updated;
    },
    async updateSeries(organizationId, seriesId, patch) {
      await db
        .update(schema.event)
        .set({
          ...(patch.title ? { title: patch.title } : {}),
          ...(patch.startsAt ? { startsAt: patch.startsAt } : {}),
          ...(patch.endsAt ? { endsAt: patch.endsAt } : {}),
        })
        .where(
          and(
            eq(schema.event.organizationId, organizationId),
            eq(schema.event.seriesId, seriesId),
            eq(schema.event.isOverride, false),
          ),
        );
    },
    async markOverride(organizationId, eventId) {
      await db
        .update(schema.event)
        .set({ isOverride: true })
        .where(and(eq(schema.event.organizationId, organizationId), eq(schema.event.id, eventId)));
    },
    async remove(organizationId, eventId) {
      await db
        .delete(schema.event)
        .where(and(eq(schema.event.organizationId, organizationId), eq(schema.event.id, eventId)));
    },
    async removeSeries(organizationId, seriesId) {
      await db
        .delete(schema.event)
        .where(
          and(eq(schema.event.organizationId, organizationId), eq(schema.event.seriesId, seriesId)),
        );
    },
  };
}
