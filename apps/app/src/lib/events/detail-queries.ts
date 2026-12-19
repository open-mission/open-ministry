import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";

/**
 * Leitura enxuta para o cabeçalho do evento e controle de acesso.
 *
 * **Sem cache de propósito** (mesma regra de `getEvent`): mutações no evento,
 * escalação ou cronograma precisam aparecer imediatamente após `router.refresh()`.
 * Evita carregar membros de departamento, pessoas, catálogo de músicas e itens
 * completos do cronograma antes de exibir o cabeçalho.
 */
export async function getEventDetailHeader(
  organizationId: string,
  eventId: string,
) {
  const [row, planItemRows] = await Promise.all([
    db.query.event.findFirst({
      where: (event, { and: andOp, eq: eqOp }) =>
        andOp(
          eqOp(event.id, eventId),
          eqOp(event.organizationId, organizationId),
        ),
      columns: {
        id: true,
        organizationId: true,
        seriesId: true,
        title: true,
        description: true,
        kind: true,
        location: true,
        startsAt: true,
        endsAt: true,
        recurrence: true,
        recurrenceInterval: true,
        recurrenceEndsAt: true,
      },
      with: {
        departments: {
          columns: {
            id: true,
            departmentId: true,
          },
          with: {
            department: {
              columns: {
                id: true,
                name: true,
              },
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
                departmentId: true,
                functionId: true,
              },
            },
          },
        },
      },
    }),
    db
      .select({ songId: schema.eventPlanItem.songId })
      .from(schema.eventPlanItem)
      .where(eq(schema.eventPlanItem.eventId, eventId)),
  ]);

  if (!row) {
    return null;
  }

  return {
    ...row,
    planItemsCount: planItemRows.length,
    hasStageSongs: planItemRows.some((item) => Boolean(item.songId)),
  };
}

export type EventDetailHeaderRecord = NonNullable<
  Awaited<ReturnType<typeof getEventDetailHeader>>
>;

/**
 * Itens do cronograma do culto para a aba "Cronograma do Culto" (`order`).
 * Sem cache para refletir alterações imediatamente após mutações e `router.refresh()`.
 */
export async function getEventPlanItems(
  organizationId: string,
  eventId: string,
) {
  const owned = await db
    .select({ id: schema.event.id })
    .from(schema.event)
    .where(
      and(
        eq(schema.event.id, eventId),
        eq(schema.event.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!owned[0]) {
    return [];
  }

  const rows = await db.query.eventPlanItem.findMany({
    where: eq(schema.eventPlanItem.eventId, eventId),
    columns: {
      id: true,
      eventId: true,
      sectionId: true,
      type: true,
      title: true,
      description: true,
      durationSeconds: true,
      order: true,
      personId: true,
      customResponsible: true,
      songId: true,
    },
    with: {
      person: {
        columns: {
          id: true,
          name: true,
          image: true,
        },
        with: {
          user: {
            columns: { image: true },
          },
        },
      },
      song: {
        columns: {
          id: true,
          title: true,
          artist: true,
          tone: true,
          capo: true,
          bpm: true,
          timeSignature: true,
          chords: true,
          lyrics: true,
          youtubeUrl: true,
          youtubeMusicUrl: true,
          spotifyUrl: true,
        },
      },
    },
    orderBy: (items, { asc: ascending }) => [
      ascending(items.order),
      ascending(items.createdAt),
    ],
  });

  return rows.map((row) => ({
    ...row,
    person: row.person
      ? {
          id: row.person.id,
          name: row.person.name,
          avatarUrl: row.person.user?.image ?? row.person.image ?? null,
          user: row.person.user,
        }
      : null,
  }));
}

/**
 * Escalações completas (com pessoa e função) para a aba "Escala & Equipes" (`teams`).
 * Sem cache para manter a atualização imediata na escalação/remoção.
 */
export async function getEventScheduleAssignments(
  organizationId: string,
  eventId: string,
) {
  const owned = await db
    .select({ id: schema.event.id })
    .from(schema.event)
    .where(
      and(
        eq(schema.event.id, eventId),
        eq(schema.event.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!owned[0]) {
    return [];
  }

  const eventSchedule = await db.query.schedule.findFirst({
    where: eq(schema.schedule.eventId, eventId),
    columns: { id: true },
    with: {
      assignments: {
        with: {
          person: { with: { user: true } },
          function: {
            columns: { name: true },
          },
        },
        orderBy: (assignments, { asc: ascending }) => [
          ascending(assignments.createdAt),
        ],
      },
    },
  });

  return eventSchedule?.assignments ?? [];
}

/**
 * Filtra as funções de cada departamento atuante pelas funções configuradas no evento.
 */
export function filterEventActingDepartments<
  T extends { id: string; functions: { id: string }[] },
>(
  actingDepartments: T[],
  eventFunctions: readonly { departmentId: string; functionId: string }[],
): T[] {
  const eventFunctionIdsByDept = eventFunctions.reduce<
    Record<string, Set<string>>
  >((acc, item) => {
    if (!acc[item.departmentId]) {
      acc[item.departmentId] = new Set();
    }
    acc[item.departmentId].add(item.functionId);
    return acc;
  }, {});

  return actingDepartments.map((dept) => {
    const configuredFunctionIds = eventFunctionIdsByDept[dept.id];
    if (configuredFunctionIds && configuredFunctionIds.size > 0) {
      return {
        ...dept,
        functions: dept.functions.filter((fn) =>
          configuredFunctionIds.has(fn.id),
        ),
      };
    }
    return dept;
  });
}
