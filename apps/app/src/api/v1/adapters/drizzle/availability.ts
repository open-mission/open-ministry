import "server-only";

import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { emptyWeek } from "@openministry/core";
import type {
  AvailabilityRepositoryPort,
  SaveWeeklyInput,
  UnavailabilityInput,
} from "@openministry/core";

export function createDrizzleAvailabilityRepository(): AvailabilityRepositoryPort {
  return {
    async getWeekly(organizationId, personId) {
      const rows = await db
        .select()
        .from(schema.personAvailability)
        .where(
          and(
            eq(schema.personAvailability.organizationId, organizationId),
            eq(schema.personAvailability.personId, personId),
          ),
        );
      return emptyWeek().map((day) => {
        const saved = rows.find((row) => row.dayOfWeek === day.dayOfWeek);
        if (!saved) return day;
        return {
          dayOfWeek: day.dayOfWeek,
          periods: saved.periods,
          notes: saved.notes,
          informed: true,
          updatedAt: saved.updatedAt,
        };
      });
    },
    async saveWeekly(organizationId, personId, input: SaveWeeklyInput) {
      await db
        .insert(schema.personAvailability)
        .values(
          input.days.map((day) => ({
            id: crypto.randomUUID(),
            organizationId,
            personId,
            dayOfWeek: day.dayOfWeek,
            periods: [...day.periods],
            notes: day.notes ?? input.generalNotes ?? null,
          })),
        )
        .onConflictDoUpdate({
          target: [
            schema.personAvailability.organizationId,
            schema.personAvailability.personId,
            schema.personAvailability.dayOfWeek,
          ],
          set: {
            periods: sql`excluded.periods`,
            notes: sql`excluded.notes`,
          },
        });
    },
    async listUnavailability(organizationId, personId) {
      return db
        .select()
        .from(schema.personUnavailability)
        .where(
          and(
            eq(schema.personUnavailability.organizationId, organizationId),
            eq(schema.personUnavailability.personId, personId),
          ),
        )
        .orderBy(schema.personUnavailability.date);
    },
    async findUnavailability(organizationId, personId, date) {
      const rows = await db
        .select()
        .from(schema.personUnavailability)
        .where(
          and(
            eq(schema.personUnavailability.organizationId, organizationId),
            eq(schema.personUnavailability.personId, personId),
            eq(schema.personUnavailability.date, date),
          ),
        )
        .limit(1);
      return rows[0] ?? null;
    },
    async saveUnavailability(organizationId, personId, input: UnavailabilityInput) {
      const id = crypto.randomUUID();
      await db
        .insert(schema.personUnavailability)
        .values({
          id,
          organizationId,
          personId,
          date: input.date,
          reason: input.reason ?? null,
          allDay: input.allDay,
          periods: [...(input.periods ?? [])],
        })
        .onConflictDoUpdate({
          target: [
            schema.personUnavailability.organizationId,
            schema.personUnavailability.personId,
            schema.personUnavailability.date,
          ],
          set: {
            reason: input.reason ?? null,
            allDay: input.allDay,
            periods: input.periods,
          },
        });
      const saved = await this.findUnavailability(organizationId, personId, input.date);
      if (!saved) throw new Error("Failed to save unavailability.");
      return saved;
    },
    async deleteUnavailability(organizationId, personId, id) {
      await db
        .delete(schema.personUnavailability)
        .where(
          and(
            eq(schema.personUnavailability.organizationId, organizationId),
            eq(schema.personUnavailability.personId, personId),
            eq(schema.personUnavailability.id, id),
          ),
        );
    },
    async findByDate(organizationId, from, to, personIds) {
      if (personIds !== undefined && personIds.length === 0) return [];
      return db
        .select()
        .from(schema.personUnavailability)
        .where(
          and(
            eq(schema.personUnavailability.organizationId, organizationId),
            gte(schema.personUnavailability.date, from),
            lte(schema.personUnavailability.date, to),
            ...(personIds && personIds.length
              ? [inArray(schema.personUnavailability.personId, [...personIds])]
              : []),
          ),
        );
    },
    async listPersonNames(organizationId, personIds) {
      if (!personIds.length) return {};
      const rows = await db
        .select({ id: schema.person.id, name: schema.person.name })
        .from(schema.person)
        .where(
          and(
            eq(schema.person.organizationId, organizationId),
            inArray(schema.person.id, [...personIds]),
          ),
        );
      return Object.fromEntries(rows.map((row) => [row.id, row.name]));
    },
    async listDepartmentIds(organizationId, personId) {
      const rows = await db
        .select({ departmentId: schema.departmentMember.departmentId })
        .from(schema.departmentMember)
        .innerJoin(schema.department, eq(schema.department.id, schema.departmentMember.departmentId))
        .where(
          and(
            eq(schema.department.organizationId, organizationId),
            eq(schema.departmentMember.personId, personId),
          ),
        );
      return rows.map((row) => row.departmentId);
    },
    async listPersonIdsByDepartments(organizationId, departmentIds) {
      if (!departmentIds.length) return [];
      const rows = await db
        .select({ personId: schema.departmentMember.personId })
        .from(schema.departmentMember)
        .innerJoin(schema.department, eq(schema.department.id, schema.departmentMember.departmentId))
        .where(
          and(
            eq(schema.department.organizationId, organizationId),
            inArray(schema.departmentMember.departmentId, [...departmentIds]),
          ),
        );
      return [...new Set(rows.map((row) => row.personId))];
    },
  };
}
