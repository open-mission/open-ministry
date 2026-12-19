import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import type { AvailabilityPeriod } from "@/db/schema";
import {
  DAYS_OF_WEEK,
  type DayAvailability,
  type MyAvailabilityResult,
} from "@/lib/availability";

/**
 * Leitura canônica da disponibilidade semanal de uma pessoa, usada pela
 * server action `getMyAvailabilityAction` e pela Home (que já resolveu o
 * contexto, a permissão e o cadastro de pessoa).
 */
export async function getWeeklyAvailabilityForPerson(
  organizationId: string,
  personId: string,
): Promise<MyAvailabilityResult> {
  const rows = await db.query.personAvailability.findMany({
    where: and(
      eq(schema.personAvailability.organizationId, organizationId),
      eq(schema.personAvailability.personId, personId),
    ),
  });

  const dayMap = new Map(rows.map((row) => [row.dayOfWeek, row]));

  const days: DayAvailability[] = DAYS_OF_WEEK.map((day) => {
    const existing = dayMap.get(day.index);
    return {
      dayOfWeek: day.index,
      periods: (existing?.periods as AvailabilityPeriod[]) || [],
      notes: existing?.notes || null,
      informed: Boolean(existing),
      updatedAt: existing?.updatedAt ?? null,
    };
  });

  const generalNotes = rows.find((row) => row.notes)?.notes ?? null;
  const updatedAt = rows.reduce<Date | null>((latest, row) => {
    if (!latest || row.updatedAt > latest) return row.updatedAt;
    return latest;
  }, null);

  return {
    personId,
    days,
    notes: generalNotes,
    hasSaved: rows.length > 0,
    updatedAt,
  };
}
