import "server-only";

import { and, desc, eq, gte, ilike, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import type { Page } from "@openministry/core";
import type {
  AssignmentSummary,
  MoodInput,
  MoodRecord,
  PeopleRepositoryPort,
  PersonInput,
  PersonRecord,
  UpdatePersonInput,
} from "@openministry/core";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

function toPerson(row: typeof schema.person.$inferSelect): PersonRecord {
  return { ...row };
}

export function createDrizzlePeopleRepository(): PeopleRepositoryPort {
  return {
    async list(organizationId, filter) {
      const conditions = [eq(schema.person.organizationId, organizationId)];
      if (filter.search) {
        const term = `%${filter.search}%`;
        conditions.push(
          or(ilike(schema.person.name, term), ilike(schema.person.email, term))!,
        );
      }
      if (filter.hasAccount === "linked") conditions.push(isNotNull(schema.person.userId));
      if (filter.hasAccount === "unlinked") conditions.push(isNull(schema.person.userId));
      if (filter.departmentId) {
        const memberIds = await db
          .select({ personId: schema.departmentMember.personId })
          .from(schema.departmentMember)
          .innerJoin(
            schema.department,
            eq(schema.department.id, schema.departmentMember.departmentId),
          )
          .where(
            and(
              eq(schema.department.organizationId, organizationId),
              eq(schema.departmentMember.departmentId, filter.departmentId),
            ),
          );
        conditions.push(inArray(schema.person.id, memberIds.map((row) => row.personId)));
      }
      if (filter.birthdayMonth) {
        conditions.push(
          sql`substring(${schema.person.birthday}, 6, 2) = ${String(filter.birthdayMonth).padStart(2, "0")}`,
        );
      }
      const where = and(...conditions);
      const total = await db.$count(schema.person, where);
      const rows = await db
        .select()
        .from(schema.person)
        .where(where)
        .orderBy(schema.person.name)
        .limit(filter.limit)
        .offset((filter.page - 1) * filter.limit);
      return {
        items: rows.map(toPerson),
        meta: {
          page: filter.page,
          limit: filter.limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / filter.limit)),
          hasNext: filter.page * filter.limit < total,
        },
      } as Page<PersonRecord>;
    },
    async findById(organizationId, personId) {
      const rows = await db
        .select()
        .from(schema.person)
        .where(and(eq(schema.person.organizationId, organizationId), eq(schema.person.id, personId)))
        .limit(1);
      return rows[0] ? toPerson(rows[0]) : null;
    },
    async findByEmail(organizationId, email) {
      const rows = await db
        .select()
        .from(schema.person)
        .where(
          and(
            eq(schema.person.organizationId, organizationId),
            eq(schema.person.email, email.toLowerCase()),
          ),
        )
        .limit(1);
      return rows[0] ? toPerson(rows[0]) : null;
    },
    async findByUserId(organizationId, userId) {
      const rows = await db
        .select()
        .from(schema.person)
        .where(
          and(eq(schema.person.organizationId, organizationId), eq(schema.person.userId, userId)),
        )
        .limit(1);
      return rows[0] ? toPerson(rows[0]) : null;
    },
    async create(organizationId, input: PersonInput) {
      const id = crypto.randomUUID();
      await db.insert(schema.person).values({
        id,
        organizationId,
        name: input.name,
        email: input.email ?? null,
        phone: input.phone ?? null,
        birthday: input.birthday ?? null,
      });
      const person = await this.findById(organizationId, id);
      if (!person) throw new Error("Failed to create person.");
      return person;
    },
    async update(organizationId, personId, input: UpdatePersonInput) {
      const patch: Mutable<Partial<PersonRecord>> = {};
      if (input.name !== undefined) patch.name = input.name;
      if (input.email !== undefined) patch.email = input.email;
      if (input.phone !== undefined) patch.phone = input.phone;
      if (input.birthday !== undefined) patch.birthday = input.birthday;
      await db
        .update(schema.person)
        .set(patch)
        .where(and(eq(schema.person.organizationId, organizationId), eq(schema.person.id, personId)));
      const person = await this.findById(organizationId, personId);
      if (!person) throw new Error(`Person ${personId} not found.`);
      return person;
    },
    async remove(organizationId, personId) {
      await db
        .delete(schema.person)
        .where(and(eq(schema.person.organizationId, organizationId), eq(schema.person.id, personId)));
    },
    async setLink(organizationId, personId, userId) {
      await db
        .update(schema.person)
        .set({ userId })
        .where(and(eq(schema.person.organizationId, organizationId), eq(schema.person.id, personId)));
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
    async listAssignments(organizationId, personId): Promise<readonly AssignmentSummary[]> {
      const rows = await db
        .select({
          eventId: schema.event.id,
          title: schema.event.title,
          startsAt: schema.event.startsAt,
        })
        .from(schema.scheduleAssignment)
        .innerJoin(schema.schedule, eq(schema.schedule.id, schema.scheduleAssignment.scheduleId))
        .innerJoin(schema.event, eq(schema.event.id, schema.schedule.eventId))
        .where(
          and(eq(schema.event.organizationId, organizationId), eq(schema.scheduleAssignment.personId, personId)),
        )
        .orderBy(desc(schema.event.startsAt))
        .limit(20);
      return rows.map((row) => ({ ...row, status: "assigned" }));
    },
    async listMoods(organizationId, personId, limit) {
      return db
        .select()
        .from(schema.personMood)
        .where(
          and(eq(schema.personMood.organizationId, organizationId), eq(schema.personMood.personId, personId)),
        )
        .orderBy(desc(schema.personMood.date))
        .limit(limit);
    },
    async listOrganizationMoods(organizationId, since) {
      return db
        .select()
        .from(schema.personMood)
        .where(
          and(eq(schema.personMood.organizationId, organizationId), gte(schema.personMood.date, since)),
        )
        .orderBy(desc(schema.personMood.date))
        .limit(500);
    },
    async upsertMood(organizationId, personId, userId, date, input: MoodInput) {
      const id = crypto.randomUUID();
      await db
        .insert(schema.personMood)
        .values({
          id,
          organizationId,
          personId,
          userId,
          date,
          score: input.score,
          needsPrayer: input.needsPrayer,
          needsTalk: input.needsTalk,
          notes: input.notes ?? null,
        })
        .onConflictDoUpdate({
          target: [schema.personMood.organizationId, schema.personMood.personId, schema.personMood.date],
          set: {
            score: input.score,
            needsPrayer: input.needsPrayer,
            needsTalk: input.needsTalk,
            notes: input.notes ?? null,
            userId,
          },
        });
      const rows = await db
        .select()
        .from(schema.personMood)
        .where(
          and(
            eq(schema.personMood.organizationId, organizationId),
            eq(schema.personMood.personId, personId),
            eq(schema.personMood.date, date),
          ),
        )
        .limit(1);
      if (!rows[0]) throw new Error("Failed to save mood.");
      return rows[0] as MoodRecord;
    },
  };
}
