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
  const result = await db.query.event.findFirst({
    where: and(
      eq(schema.event.id, eventId),
      eq(schema.event.organizationId, organizationId),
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
      planItems: { columns: { songId: true } },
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
  });
  if (!result) return null;
  const { planItems: planItemRows, ...row } = result;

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
  const event = await db.query.event.findFirst({
    where: and(
      eq(schema.event.id, eventId),
      eq(schema.event.organizationId, organizationId),
    ),
    columns: { id: true },
    with: {
      planItems: {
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
      },
    },
  });
  const rows = event?.planItems ?? [];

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
