import "server-only";

import { and, desc, eq, gte, inArray } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import type {
  MoodInput,
  MoodRecord,
  PeopleRepositoryPort,
} from "@openministry/core";

export type MoodMethods = Pick<
  PeopleRepositoryPort,
  "listMoods" | "listOrganizationMoods" | "upsertMood"
>;

export function createPeopleMoodRepository(): MoodMethods {
  return {
    async listMoods(organizationId, personId, limit) {
      return db
        .select()
        .from(schema.personMood)
        .where(
          and(
            eq(schema.personMood.organizationId, organizationId),
            eq(schema.personMood.personId, personId),
          ),
        )
        .orderBy(desc(schema.personMood.date))
        .limit(limit);
    },
    async listOrganizationMoods(organizationId, since, personIds) {
      if (personIds !== undefined && personIds.length === 0) return [];
      return db
        .select()
        .from(schema.personMood)
        .where(
          and(
            eq(schema.personMood.organizationId, organizationId),
            gte(schema.personMood.date, since),
            ...(personIds ? [inArray(schema.personMood.personId, [...personIds])] : []),
          ),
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
