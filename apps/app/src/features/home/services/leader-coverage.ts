import "server-only";

import { and, count, eq, gte, lt } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { apiV1Server } from "@/lib/api-v1-server";
import {
  buildEventUnavailability,
  type TeamAvailabilityEntry,
} from "@/lib/event-unavailability";
import { formatDateToYYYYMMDD, getPeriodFromDate } from "@/lib/availability";
import { listUpcomingEvents } from "@/lib/events";
import type {
  LeaderCoverageData,
  LeaderService,
  LeaderServiceSlot,
  LeaderVolunteer,
} from "@/features/home/lib/leader-coverage-types";

export type {
  LeaderCoverageData,
  LeaderService,
  LeaderServiceSlot,
  LeaderVolunteer,
} from "@/features/home/lib/leader-coverage-types";

const MAX_SERVICES = 3;

function monthBounds(now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return { start, end };
}

async function queryCoverageMembers(departmentIds: string[]) {
  return db.query.departmentMember.findMany({
    where: (table, { inArray }) => inArray(table.departmentId, departmentIds),
    columns: { departmentId: true },
    with: {
      department: { columns: { name: true } },
      person: {
        columns: {
          id: true,
          name: true,
          image: true,
          organizationId: true,
        },
        with: { user: { columns: { image: true } } },
      },
      assignments: {
        columns: { experienceLevel: true, functionId: true },
      },
    },
  });
}

type CoverageMember = Awaited<
  ReturnType<typeof queryCoverageMembers>
>[number];

async function loadTeamAvailability(services: LeaderService[]) {
  if (services.length === 0) {
    return [] as TeamAvailabilityEntry[];
  }

  const dates = services.map((service) => service.startsAt.getTime());
  const from = formatDateToYYYYMMDD(new Date(Math.min(...dates)));
  const to = formatDateToYYYYMMDD(new Date(Math.max(...dates)));

  return apiV1Server<TeamAvailabilityEntry[]>(
    `/availability/team?from=${from}&to=${to}`,
  ).catch(() => [] as TeamAvailabilityEntry[]);
}

type UpcomingEvents = Awaited<ReturnType<typeof listUpcomingEvents>>;

type MonthAssignmentRow = { personId: string; total: number };

async function queryMonthAssignments(
  organizationId: string,
  start: Date,
  end: Date,
) {
  return db
    .select({
      personId: schema.scheduleAssignment.personId,
      total: count(),
    })
    .from(schema.scheduleAssignment)
    .innerJoin(
      schema.schedule,
      eq(schema.schedule.id, schema.scheduleAssignment.scheduleId),
    )
    .innerJoin(schema.event, eq(schema.event.id, schema.schedule.eventId))
    .where(
      and(
        eq(schema.event.organizationId, organizationId),
        gte(schema.event.startsAt, start),
        lt(schema.event.startsAt, end),
      ),
    )
    .groupBy(schema.scheduleAssignment.personId);
}

/**
 * Dados da "Visão do Líder" da Home (quadro `1.2`).
 *
 * Monta, para os próximos encontros dos departamentos que a pessoa lidera:
 * cobertura por função, quem já está escalado e quem avisou que não pode.
 * A escalação em si continua na server action `saveScheduleAssignmentAction`.
 */
export async function getLeaderCoverage(
  organizationId: string,
  actor: { isAdmin: boolean; ledDepartmentIds: string[] },
  options?: { upcomingEvents?: UpcomingEvents | Promise<UpcomingEvents> },
): Promise<LeaderCoverageData> {
  const departmentScope = actor.isAdmin ? null : new Set(actor.ledDepartmentIds);
  const { start, end } = monthBounds();

  const providedEvents = options?.upcomingEvents;
  const providedIsPromise =
    providedEvents !== undefined &&
    typeof (providedEvents as PromiseLike<UpcomingEvents>).then === "function";

  let upcomingEvents: UpcomingEvents;
  let earlyLoadRows: ReturnType<typeof queryMonthAssignments> | null = null;

  if (providedEvents !== undefined && !providedIsPromise) {
    upcomingEvents = providedEvents as UpcomingEvents;
  } else {
    // A carga mensal não depende da agenda: começa junto com a leitura dos
    // eventos. Se a agenda não citar nenhum departamento, o resultado é
    // descartado sem bloquear a resposta.
    earlyLoadRows = queryMonthAssignments(organizationId, start, end);
    void earlyLoadRows.catch(() => {});
    upcomingEvents = await (providedEvents ?? listUpcomingEvents(organizationId, 12));
  }

  const events = upcomingEvents.filter((event) => {
    if (event.kind === "rehearsal") return false;
    if (!departmentScope) return true;
    return event.departments.some((item) =>
      departmentScope.has(item.departmentId),
    );
  });

  const services = events.slice(0, MAX_SERVICES).map((event) => {
    const deptRows = event.departments.filter(
      (item) => !departmentScope || departmentScope.has(item.departmentId),
    );
    const assignments = event.schedule?.assignments ?? [];
    const openSlots: LeaderServiceSlot[] = [];
    let total = 0;
    let filled = 0;

    for (const row of deptRows) {
      const configured = (event.functions ?? []).filter(
        (item) => item.departmentId === row.departmentId,
      );
      const departmentFunctions =
        configured.length > 0
          ? row.department.functions.filter((fn) =>
              configured.some((item) => item.functionId === fn.id),
            )
          : row.department.functions;

      const assignedFunctionIds = new Set(
        assignments
          .filter((item) => item.departmentId === row.departmentId)
          .map((item) => item.functionId),
      );

      for (const fn of departmentFunctions) {
        total += 1;
        if (assignedFunctionIds.has(fn.id)) {
          filled += 1;
          continue;
        }
        openSlots.push({
          departmentId: row.departmentId,
          departmentName: row.department.name,
          functionId: fn.id,
          functionName: fn.name,
        });
      }
    }

    return {
      eventId: event.id,
      title: event.title,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      total,
      filled,
      open: Math.max(total - filled, 0),
      openSlots,
      assignedPersonIds: [
        ...new Set(assignments.map((item) => item.personId)),
      ],
      unavailablePersonIds: [] as string[],
    } satisfies LeaderService;
  });

  const departmentIds = actor.isAdmin
    ? [
        ...new Set(
          events.flatMap((event) => event.departments.map((item) => item.departmentId)),
        ),
      ]
    : actor.ledDepartmentIds;

  const membersPromise: Promise<CoverageMember[]> =
    departmentIds.length === 0
      ? Promise.resolve([])
      : queryCoverageMembers(departmentIds);
  const availabilityPromise = loadTeamAvailability(services);
  const loadRowsPromise: Promise<MonthAssignmentRow[]> =
    departmentIds.length === 0
      ? Promise.resolve([])
      : (earlyLoadRows ?? queryMonthAssignments(organizationId, start, end));

  const [loadRows, members, entries] = await Promise.all([
    loadRowsPromise,
    membersPromise,
    availabilityPromise,
  ]);

  const loadByPerson = new Map<string, number>();
  for (const row of loadRows) {
    loadByPerson.set(row.personId, row.total);
  }

  const volunteers: LeaderVolunteer[] = members
    .filter((member) => member.person?.organizationId === organizationId)
    .map((member) => {
      const experienceLevel =
        member.assignments[0]?.experienceLevel ?? null;
      return {
        personId: member.person.id,
        name: member.person.name,
        avatarUrl: member.person.user?.image ?? member.person.image ?? null,
        departmentId: member.departmentId,
        departmentName: member.department?.name ?? "",
        functionIds: member.assignments
          .map((assignment) => assignment.functionId)
          .filter((id): id is string => Boolean(id)),
        experienceLevel,
        monthAssignments: loadByPerson.get(member.person.id) ?? 0,
      };
    });

  // Indisponibilidade das datas dos serviços, quando a pessoa pode ver a equipe.
  if (services.length > 0) {
    for (const service of services) {
      const date = formatDateToYYYYMMDD(service.startsAt);
      const blocked = buildEventUnavailability(entries, {
        date,
        period: getPeriodFromDate(service.startsAt),
      });
      service.unavailablePersonIds = Object.entries(blocked)
        .filter(([, value]) => value.isBlocked)
        .map(([personId]) => personId);
    }
  }

  return { services, volunteers };
}
