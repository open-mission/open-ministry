import { and, eq, gte, lte, ne } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { remember } from "@/lib/cache";
import { clampPageLimit, paginationCacheSuffix } from "@/lib/pagination";

export * from "./recurrence-utils";

export async function listUpcomingEvents(organizationId: string, limit = 12) {
  const cutoff = new Date(Date.now() - 4 * 60 * 60 * 1000);

  return remember(
    `org:${organizationId}:events:upcoming:summary:${limit}`,
    60,
    async () => {
      return db.query.event.findMany({
        where: and(
          eq(schema.event.organizationId, organizationId),
          gte(schema.event.endsAt, cutoff),
        ),
        columns: {
          id: true, kind: true, title: true, location: true, startsAt: true, endsAt: true,
        },
        with: {
          departments: {
            columns: { departmentId: true },
            with: {
              department: {
                columns: { name: true },
                with: { functions: { columns: { id: true, name: true } } },
              },
            },
          },
          functions: { columns: { departmentId: true, functionId: true } },
          schedule: {
            columns: { id: true },
            with: {
              assignments: {
                columns: { personId: true, departmentId: true, functionId: true },
              },
            },
          },
        },
        orderBy: (events, { asc }) => [asc(events.startsAt)],
        limit,
      });
    },
    [`events:${organizationId}`],
  );
}

export async function listEvents(organizationId: string, requestedLimit = 500) {
  const limit = clampPageLimit(requestedLimit, 500, 500);
  return remember(
    `org:${organizationId}:events:all${paginationCacheSuffix(limit, 0, 500)}`,
    60,
    async () => {
      return db.query.event.findMany({
        // Ensaios têm fluxo próprio (aba do departamento) e não entram na
        // agenda de cultos nem na cobertura de escalas.
        where: and(
          eq(schema.event.organizationId, organizationId),
          ne(schema.event.kind, "rehearsal"),
        ),
        with: {
          departments: {
            with: {
              department: {
                with: { functions: true },
              },
            },
          },
          functions: true,
          schedule: {
            with: {
              assignments: {
                with: {
                  person: { with: { user: true } },
                  function: true,
                },
              },
            },
          },
        },
        orderBy: (events, { asc }) => [asc(events.startsAt)],
        limit,
      });
    },
    [`events:${organizationId}`],
  );
}

export type CalendarEventDateRange = {
  from?: Date;
  to?: Date;
};

function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0),
  );
}

function endOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      23,
      59,
      59,
      999,
    ),
  );
}

/**
 * Lean event projection for the calendar: only the fields rendered in the
 * month/week views plus the acting departments, configured function IDs and
 * assignments needed to summarize schedule coverage. Avoids loading full
 * people/users for up to 500 events.
 *
 * When `range` is provided, the overlap filter (`endsAt >= from` and
 * `startsAt <= to`) is pushed down to SQL and bucketed by UTC day so users
 * viewing the same period share cache entries.
 */
export async function listCalendarEvents(
  organizationId: string,
  range?: CalendarEventDateRange,
) {
  const hasFrom = Boolean(range?.from && !Number.isNaN(range.from.getTime()));
  const hasTo = Boolean(range?.to && !Number.isNaN(range.to.getTime()));
  const hasRange = hasFrom || hasTo;

  const sqlFrom = hasFrom ? startOfUtcDay(range!.from!) : undefined;
  const sqlTo = hasTo ? endOfUtcDay(range!.to!) : undefined;

  const cacheKey = hasRange
    ? `org:${organizationId}:events:calendar:${sqlFrom ? sqlFrom.toISOString().slice(0, 10) : "min"}:${sqlTo ? sqlTo.toISOString().slice(0, 10) : "max"}`
    : `org:${organizationId}:events:calendar`;

  return remember(
    cacheKey,
    60,
    async () => {
      const conditions = [eq(schema.event.organizationId, organizationId)];
      if (sqlFrom) {
        conditions.push(gte(schema.event.endsAt, sqlFrom));
      }
      if (sqlTo) {
        conditions.push(lte(schema.event.startsAt, sqlTo));
      }

      return db.query.event.findMany({
        where: conditions.length === 1 ? conditions[0] : and(...conditions),
        columns: {
          id: true,
          title: true,
          description: true,
          kind: true,
          location: true,
          startsAt: true,
          endsAt: true,
        },
        with: {
          departments: {
            columns: { departmentId: true },
            with: {
              department: {
                columns: { name: true },
                with: {
                  functions: {
                    columns: { id: true },
                  },
                },
              },
            },
          },
          functions: {
            columns: {
              departmentId: true,
              functionId: true,
            },
          },
          schedule: {
            columns: { id: true },
            with: {
              assignments: {
                columns: {
                  personId: true,
                  departmentId: true,
                  functionId: true,
                },
                with: {
                  function: {
                    columns: { name: true },
                  },
                },
              },
            },
          },
        },
        orderBy: (events, { asc }) => [asc(events.startsAt)],
        limit: hasRange ? 2000 : 500,
      });
    },
    [`events:${organizationId}`, `departments:${organizationId}`],
  );
}

export async function getSeriesOccurrenceCount(
  organizationId: string,
  seriesId: string,
) {
  const rows = await db
    .select({ id: schema.event.id })
    .from(schema.event)
    .where(
      and(
        eq(schema.event.organizationId, organizationId),
        eq(schema.event.seriesId, seriesId),
      ),
    );

  return rows.length;
}

/**
 * Evento com departamentos, escalação e cronograma.
 *
 * **Sem cache de propósito.** Esta é a leitura da tela do evento, onde cada
 * escalação/remoção precisa aparecer na hora. Com `remember` (era 120s), o
 * `router.refresh()` podia reidratar a tela com a lista antiga — ainda mais em
 * produção, onde a invalidação de tags limpa o L1 só da instância que rodou a
 * mutação. A query é pequena e roda uma vez por render.
 */
export async function getEvent(
  organizationId: string,
  eventId: string,
) {
  const row = await db.query.event.findFirst({
    where: (event, { and, eq }) =>
      and(
        eq(event.id, eventId),
        eq(event.organizationId, organizationId),
      ),
    with: {
      departments: {
        with: {
          department: {
            with: { functions: true },
          },
        },
      },
      functions: true,
      schedule: {
        with: {
          assignments: {
            with: {
              person: { with: { user: true } },
              function: true,
            },
          },
        },
      },
      planItems: {
        with: {
          person: { with: { user: true } },
          song: true,
        },
        orderBy: (items, { asc }) => [asc(items.order), asc(items.createdAt)],
      },
    },
  });

  return row ?? null;
}

export type EventRecord = NonNullable<Awaited<ReturnType<typeof getEvent>>>;
export type EventListItem = Awaited<ReturnType<typeof listEvents>>[number];

export * from "./events-pure";
export * from "./plan-utils";
