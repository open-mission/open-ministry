import "server-only";

import { and, desc, eq, gte, ilike, inArray, lte } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { validationError, type EventInput, type EventPreviewRecord, type EventRecord, type EventRepositoryPort, type EventTeamsRecord } from "@openministry/core";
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
    async findPreview(organizationId, eventId): Promise<EventPreviewRecord | null> {
      const row = await db.query.event.findFirst({
        where: and(eq(schema.event.organizationId, organizationId), eq(schema.event.id, eventId)),
        columns: { id: true, organizationId: true, title: true, description: true, kind: true, location: true, startsAt: true, endsAt: true },
        with: {
          departments: {
            columns: { departmentId: true },
            with: { department: { columns: { name: true }, with: { functions: { columns: { id: true } } } } },
          },
          functions: { columns: { departmentId: true, functionId: true } },
          schedule: {
            columns: { id: true },
            with: {
              assignments: {
                columns: { id: true, departmentId: true, functionId: true },
                with: {
                  person: { columns: { name: true, userId: true }, with: { user: { columns: { name: true } } } },
                  function: { columns: { name: true } },
                },
              },
            },
          },
          planItems: {
            columns: { id: true, order: true, type: true, title: true, description: true, durationSeconds: true, customResponsible: true },
            orderBy: (items, { asc }) => [asc(items.order)],
            with: {
              person: { columns: { name: true }, with: { user: { columns: { name: true } } } },
              song: { columns: { id: true, title: true, artist: true, tone: true, bpm: true } },
            },
          },
        },
      });
      if (!row) return null;
      return {
        id: row.id,
        organizationId: row.organizationId,
        title: row.title,
        description: row.description,
        kind: row.kind as EventPreviewRecord["kind"],
        location: row.location,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        departments: row.departments.map((item) => ({
          id: item.departmentId,
          name: item.department.name,
          functions: item.department.functions.map((fn) => ({ id: fn.id })),
        })),
        functionRequirements: row.functions.map((item) => ({ departmentId: item.departmentId, functionId: item.functionId })),
        assignments: row.schedule?.assignments.map((item) => ({
          id: item.id,
          departmentId: item.departmentId,
          functionId: item.functionId,
          personName: item.person?.user?.name ?? item.person?.name ?? null,
          personUserId: item.person?.userId ?? null,
          functionName: item.function?.name ?? null,
        })) ?? [],
        planItems: row.planItems.map((item) => ({
          id: item.id,
          order: item.order,
          type: item.type,
          title: item.title,
          description: item.description,
          durationSeconds: item.durationSeconds,
          personName: item.person?.user?.name ?? item.person?.name ?? null,
          customResponsible: item.customResponsible,
          song: item.song ? { id: item.song.id, title: item.song.title, artist: item.song.artist, tone: item.song.tone, bpm: item.song.bpm } : null,
        })),
      };
    },
    async findTeams(organizationId, eventId): Promise<EventTeamsRecord | null> {
      const row = await db.query.event.findFirst({
        where: and(eq(schema.event.organizationId, organizationId), eq(schema.event.id, eventId)),
        columns: { id: true, organizationId: true, startsAt: true, kind: true },
        with: {
          departments: {
            columns: { departmentId: true },
            with: {
              department: {
                columns: { id: true, name: true, organizationId: true },
                with: {
                  functions: { columns: { id: true, name: true }, orderBy: (fn, { asc }) => [asc(fn.createdAt)] },
                  members: {
                    columns: { personId: true, isLeader: true },
                    with: {
                      person: {
                        columns: { id: true, organizationId: true, name: true, email: true, image: true, userId: true },
                        with: { user: { columns: { name: true, image: true } } },
                      },
                    },
                  },
                },
              },
            },
          },
          functions: { columns: { departmentId: true, functionId: true } },
          schedule: {
            columns: { id: true },
            with: {
              assignments: {
                columns: { id: true, departmentId: true, functionId: true, personId: true },
                orderBy: (items, { asc }) => [asc(items.createdAt)],
                with: {
                  person: {
                    columns: { id: true, organizationId: true, name: true, email: true, image: true, userId: true },
                    with: { user: { columns: { name: true, image: true } } },
                  },
                  function: { columns: { name: true, departmentId: true } },
                },
              },
            },
          },
        },
      });
      if (!row) return null;
      const departments = row.departments
        .filter(({ department }) => department.organizationId === organizationId)
        .sort((a, b) => a.department.name.localeCompare(b.department.name, "pt-BR"));
      const actingIds = new Set(departments.map(({ department }) => department.id));
      const person = (item: NonNullable<typeof row.departments[number]["department"]["members"][number]["person"]>) => ({
        id: item.id,
        name: item.user?.name ?? item.name,
        email: item.email,
        image: item.user?.image ?? item.image,
        userId: item.userId,
        userName: item.user?.name ?? null,
        userImage: item.user?.image ?? null,
      });
      return {
        id: row.id,
        organizationId: row.organizationId,
        startsAt: row.startsAt,
        kind: row.kind as EventTeamsRecord["kind"],
        departments: departments.map(({ department }) => ({
          id: department.id,
          name: department.name,
          functions: department.functions.map(({ id, name }) => ({ id, name })),
          members: department.members.filter((member) => member.person?.organizationId === organizationId).map(({ person: memberPerson, personId, isLeader }) => ({
            personId,
            isLeader,
            person: memberPerson ? person(memberPerson) : null,
          })),
        })),
        functionRequirements: row.functions.map(({ departmentId, functionId }) => ({ departmentId, functionId })),
        assignments: row.schedule?.assignments.filter((assignment) =>
          actingIds.has(assignment.departmentId) &&
          assignment.person?.organizationId === organizationId &&
          assignment.function?.departmentId === assignment.departmentId
        ).map((assignment) => ({
          id: assignment.id,
          departmentId: assignment.departmentId,
          functionId: assignment.functionId,
          personId: assignment.personId,
          person: assignment.person ? person(assignment.person) : null,
          functionName: assignment.function?.name ?? null,
        })) ?? [],
      };
    },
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
