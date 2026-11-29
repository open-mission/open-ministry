import "server-only";

import { and, desc, eq, ilike, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import type { Page } from "@openministry/core";

import { escapeLikePattern } from "../../helpers";
import { createPeopleMoodRepository } from "./people-moods";
import type {
  AssignmentSummary,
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
        const term = `%${escapeLikePattern(filter.search)}%`;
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
        if (memberIds.length === 0) {
          return {
            items: [],
            meta: { page: filter.page, limit: filter.limit, total: 0, totalPages: 1, hasNext: false },
          };
        }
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
      if (userId && !(await this.hasOrganizationMembership(organizationId, userId))) {
        throw new Error("User is not a member of this organization.");
      }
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
    async hasOrganizationMembership(organizationId, userId) {
      const rows = await db
        .select({ id: schema.member.id })
        .from(schema.member)
        .where(
          and(eq(schema.member.organizationId, organizationId), eq(schema.member.userId, userId)),
        )
        .limit(1);
      return Boolean(rows[0]);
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
    ...createPeopleMoodRepository(),
  };
}
