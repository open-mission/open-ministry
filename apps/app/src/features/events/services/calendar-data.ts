import { and, eq, gte, lte } from "drizzle-orm";
import { formatInTimeZone } from "date-fns-tz";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { getPersonMembershipsForUser } from "@/lib/agenda";
import type { CalendarItem, CalendarPreferences } from "@/lib/calendar";
import { listCalendarEvents, scheduleProgress } from "@/lib/events";
import { ensurePersonForUser, listPeopleSummary } from "@/lib/people";
import { personDisplayBirthday, personDisplayName } from "@/lib/person-format";
import { getUserRecord } from "@/lib/user-record";

export type CalendarActor = {
  organizationId: string;
  userId: string;
  name: string;
  email: string;
  image: string | null;
  birthday: string | null;
  isAdmin: boolean;
};

export type CalendarDateRangeInput = {
  from?: string;
  to?: string;
  view?: string;
};

export type ResolvedCalendarWindowBounds = {
  hasRange: boolean;
  fromMs: number | null;
  toMs: number | null;
  fromDate: Date | undefined;
  toDate: Date | undefined;
};

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_BIRTHDAY_YEAR_SPAN = 11;

const PERIOD_LABELS: Record<schema.AvailabilityPeriod, string> = {
  morning: "Manhã",
  afternoon: "Tarde",
  evening: "Noite",
};

const UNAVAILABILITY_COLUMNS = {
  id: true,
  personId: true,
  date: true,
  allDay: true,
  periods: true,
  reason: true,
} as const;

function parseRangeBound(
  value: string | undefined,
  edge: "start" | "end",
): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const normalized =
    DATE_ONLY_PATTERN.test(trimmed) && edge === "end"
      ? `${trimmed}T23:59:59.999Z`
      : trimmed;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? null : ms;
}

export function resolveCalendarWindowBounds(
  range?: CalendarDateRangeInput,
): ResolvedCalendarWindowBounds {
  const fromMs = parseRangeBound(range?.from, "start");
  const toMs = parseRangeBound(range?.to, "end");

  return {
    hasRange: fromMs !== null || toMs !== null,
    fromMs,
    toMs,
    fromDate: fromMs !== null ? new Date(fromMs) : undefined,
    toDate: toMs !== null ? new Date(toMs) : undefined,
  };
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Computes timezone-agnostic SQL date-key bounds for prefetching
 * `person_unavailability` in parallel before `userRow.timezone` is loaded.
 * Padding UTC date keys by ±2 days guarantees coverage of ±1 local day across
 * all IANA timezones (UTC-12 to UTC+14); exact instant overlap runs in JS.
 */
export function resolveUnavailabilityPrefetchBounds(
  bounds: ResolvedCalendarWindowBounds,
): { fromDateKey: string | null; toDateKey: string | null } {
  return {
    fromDateKey: bounds.fromDate
      ? shiftDateKey(bounds.fromDate.toISOString().slice(0, 10), -2)
      : null,
    toDateKey: bounds.toDate
      ? shiftDateKey(bounds.toDate.toISOString().slice(0, 10), 2)
      : null,
  };
}

function safeFormatDateKey(date: Date, timeZone: string): string {
  try {
    return formatInTimeZone(date, timeZone, "yyyy-MM-dd");
  } catch {
    return formatInTimeZone(date, "America/Sao_Paulo", "yyyy-MM-dd");
  }
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function resolveBirthdayDateKey(
  year: number,
  month: number,
  day: number,
): string {
  const clampedDay = Math.min(day, daysInMonth(year, month));
  return `${year}-${String(month).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

/**
 * Returns only the calendar years that intersect the requested date range.
 * Without a range, preserves the legacy `[currentYear - 1, currentYear, currentYear + 1]`
 * window for backwards compatibility with existing API consumers.
 */
export function resolveBirthdayYears(
  fromDateKey: string | null,
  toDateKey: string | null,
  currentYear: number,
): number[] {
  if (!fromDateKey && !toDateKey) {
    return [currentYear - 1, currentYear, currentYear + 1];
  }
  if (fromDateKey && toDateKey && fromDateKey > toDateKey) {
    return [];
  }

  const startYear = fromDateKey
    ? Number(fromDateKey.slice(0, 4))
    : Math.min(Number(toDateKey!.slice(0, 4)) - 1, currentYear - 1);
  const endYear = toDateKey
    ? Number(toDateKey.slice(0, 4))
    : Math.max(Number(fromDateKey!.slice(0, 4)) + 1, currentYear + 1);

  if (!Number.isInteger(startYear) || !Number.isInteger(endYear) || startYear > endYear) {
    return [];
  }

  const cappedEnd = Math.min(endYear, startYear + MAX_BIRTHDAY_YEAR_SPAN - 1);
  const years: number[] = [];
  for (let year = startYear; year <= cappedEnd; year++) {
    years.push(year);
  }
  return years;
}

function overlapsBounds(
  startsAtIso: string,
  endsAtIso: string,
  bounds: ResolvedCalendarWindowBounds,
): boolean {
  if (!bounds.hasRange) return true;
  const start = Date.parse(startsAtIso);
  const end = Date.parse(endsAtIso);
  if (Number.isNaN(start)) return false;
  if (bounds.fromMs !== null && (Number.isNaN(end) ? start : end) < bounds.fromMs) {
    return false;
  }
  if (bounds.toMs !== null && start > bounds.toMs) {
    return false;
  }
  return true;
}

export async function getCalendarBundle(
  actor: CalendarActor,
  range?: CalendarDateRangeInput,
): Promise<{
  items: CalendarItem[];
  preferences: CalendarPreferences;
  canViewTeamAvailability: boolean;
}> {
  const bounds = resolveCalendarWindowBounds(range);
  // Only admins can read church-wide availability before membership is resolved.
  const shouldPrefetchUnavailabilities = actor.isAdmin;
  const prefetchBounds = shouldPrefetchUnavailabilities
    ? resolveUnavailabilityPrefetchBounds(bounds)
    : null;

  const prefetchUnavailabilitiesPromise = shouldPrefetchUnavailabilities
    ? (() => {
        const conditions = [
          eq(schema.personUnavailability.organizationId, actor.organizationId),
        ];
        if (prefetchBounds?.fromDateKey) {
          conditions.push(
            gte(schema.personUnavailability.date, prefetchBounds.fromDateKey),
          );
        }
        if (prefetchBounds?.toDateKey) {
          conditions.push(
            lte(schema.personUnavailability.date, prefetchBounds.toDateKey),
          );
        }
        return db.query.personUnavailability.findMany({
          where: conditions.length === 1 ? conditions[0] : and(...conditions),
          columns: UNAVAILABILITY_COLUMNS,
          orderBy: (table, { asc }) => [asc(table.date)],
        });
      })()
    : Promise.resolve(null);

  // Events, people, preferences and admin unavailabilities are
  // independent, so they load together without a sequential wait.
  const [userRow, events, people, prefetchedUnavailabilities] =
    await Promise.all([
      getUserRecord(actor.userId),
      listCalendarEvents(
        actor.organizationId,
        bounds.hasRange
          ? { from: bounds.fromDate, to: bounds.toDate }
          : undefined,
      ),
      listPeopleSummary(actor.organizationId),
      prefetchUnavailabilitiesPromise,
    ]);

  const preferences: CalendarPreferences = {
    weekStartsOn: userRow?.weekStartsOn === 1 ? 1 : 0,
    timezone: userRow?.timezone || "America/Sao_Paulo",
  };

  // Pad SQL date-key bounds by ±1 day so timezone differences never drop edge
  // unavailability or birthday entries; exact instant overlap runs below.
  const sqlFromDateKey = bounds.fromDate
    ? shiftDateKey(safeFormatDateKey(bounds.fromDate, preferences.timezone), -1)
    : null;
  const sqlToDateKey = bounds.toDate
    ? shiftDateKey(safeFormatDateKey(bounds.toDate, preferences.timezone), 1)
    : null;

  const currentPerson = people.find(
    (item) => item.userId === actor.userId,
  );
  const person =
    currentPerson ??
    (await ensurePersonForUser(actor.organizationId, {
      id: actor.userId,
      name: userRow?.name ?? actor.name,
      email: userRow?.email ?? actor.email,
      image: userRow ? userRow.image : actor.image,
      birthday: userRow ? userRow.birthday : actor.birthday,
    }));

  // A person created after the summary was cached is not in `people` yet, so
  // their leadership has to be loaded separately for the visibility rule.
  const currentMemberships =
    currentPerson?.memberships ??
    (person
      ? await getPersonMembershipsForUser(actor.organizationId, actor.userId)
      : []);

  const peopleById = new Map(people.map((item) => [item.id, item]));

  // Admins see the whole church; department leaders see the people they lead.
  // Members only see their own unavailability.
  const ledDepartmentIds = actor.isAdmin
    ? null
    : new Set(
        currentMemberships
          .filter((membership) => membership.isLeader)
          .map((membership) => membership.departmentId),
      );
  const canViewTeamAvailability =
    actor.isAdmin || (ledDepartmentIds?.size ?? 0) > 0;

  let unavailabilities = prefetchedUnavailabilities;
  if (unavailabilities === null) {
    const unavailConditions = [
      eq(schema.personUnavailability.organizationId, actor.organizationId),
    ];
    if (!canViewTeamAvailability && person) {
      unavailConditions.push(
        eq(schema.personUnavailability.personId, person.id),
      );
    }
    if (sqlFromDateKey) {
      unavailConditions.push(
        gte(schema.personUnavailability.date, sqlFromDateKey),
      );
    }
    if (sqlToDateKey) {
      unavailConditions.push(
        lte(schema.personUnavailability.date, sqlToDateKey),
      );
    }

    unavailabilities =
      canViewTeamAvailability || person
        ? await db.query.personUnavailability.findMany({
            where:
              unavailConditions.length === 1
                ? unavailConditions[0]
                : and(...unavailConditions),
            columns: UNAVAILABILITY_COLUMNS,
            orderBy: (table, { asc }) => [asc(table.date)],
          })
        : [];
  }

  const items: CalendarItem[] = [];

  // 1. Process church events & personal assignments
  for (const event of events) {
    const startsAt = event.startsAt.toISOString();
    const endsAt = event.endsAt.toISOString();
    if (!overlapsBounds(startsAt, endsAt, bounds)) continue;

    const assignments = event.schedule?.assignments ?? [];
    const myAssignments = person
      ? assignments.filter((a) => a.personId === person.id)
      : [];

    const eventDeptIds = event.departments.map((d) => d.departmentId);
    const scheduledDepartmentIds = new Set(
      event.functions.length > 0
        ? event.functions.map((item) => item.departmentId)
        : event.departments
            .filter((item) => item.department.functions.length > 0)
            .map((item) => item.departmentId),
    );
    const scheduleCoverage = scheduleProgress(event);
    const assignedDepartmentIds = new Set(
      assignments
        .filter((assignment) =>
          scheduledDepartmentIds.has(assignment.departmentId),
        )
        .map((assignment) => assignment.departmentId),
    );
    const scheduleSummary =
      scheduledDepartmentIds.size > 0
        ? {
            teamsAssigned: assignedDepartmentIds.size,
            teamsTotal: scheduledDepartmentIds.size,
            status: scheduleCoverage.status,
          }
        : undefined;

    // Push church event
    items.push({
      id: `event-${event.id}`,
      type: "event",
      title: event.title,
      description: event.description,
      startsAt,
      endsAt,
      allDay: false,
      color: event.kind === "service" ? "primary" : "purple",
      location: event.location,
      href: `/events/${event.id}`,
      ...(scheduleSummary ? { scheduleSummary } : {}),
      metadata: {
        eventId: event.id,
        eventKind: event.kind,
        departmentIds: eventDeptIds,
        isMyAssignment: myAssignments.length > 0,
      },
    });

    // If user is assigned, create dedicated assignment item grouped by event
    if (myAssignments.length > 0) {
      const distinctFunctions = Array.from(
        new Set(myAssignments.map((a) => a.function.name).filter(Boolean)),
      );
      const distinctDepts = Array.from(
        new Set(
          myAssignments
            .map(
              (a) =>
                event.departments.find((d) => d.departmentId === a.departmentId)
                  ?.department?.name,
            )
            .filter((name): name is string => Boolean(name)),
        ),
      );

      const functionsLabel =
        distinctFunctions.length === 1
          ? distinctFunctions[0]
          : distinctFunctions.join(", ");

      const deptLabel = distinctDepts.join(", ");
      const assignmentInfo = deptLabel
        ? `Escalado: ${functionsLabel} · ${deptLabel}`
        : `Escalado: ${functionsLabel}`;

      items.push({
        id: `assignment-event-${event.id}`,
        type: "assignment",
        title: event.title,
        subtitle: assignmentInfo,
        description: `Funções: ${functionsLabel} no evento ${event.title}`,
        startsAt,
        endsAt,
        allDay: false,
        color: "emerald",
        location: event.location,
        href: `/events/${event.id}`,
        metadata: {
          eventId: event.id,
          departmentId: myAssignments[0]?.departmentId,
          departmentIds: eventDeptIds,
          departmentName: deptLabel,
          functionName: functionsLabel,
          isMyAssignment: true,
        },
      });
    }
  }

  // 2. Process unavailabilities (own + team, when the user leads people)
  for (const unavail of unavailabilities) {
    const isMine = Boolean(person && unavail.personId === person.id);
    const owner = peopleById.get(unavail.personId);
    const ownerDepartmentIds =
      owner?.memberships?.map((membership) => membership.departmentId) ?? [];

    if (!isMine) {
      if (!canViewTeamAvailability) continue;
      if (
        ledDepartmentIds &&
        !ownerDepartmentIds.some((departmentId) =>
          ledDepartmentIds.has(departmentId),
        )
      ) {
        continue;
      }
    }

    const dateStr = unavail.date; // "YYYY-MM-DD"
    // Use noon UTC to avoid date shifting across global timezones
    const startsAt = `${dateStr}T12:00:00.000Z`;
    const endsAt = `${dateStr}T23:59:59.000Z`;
    if (!overlapsBounds(startsAt, endsAt, bounds)) continue;

    const ownerName = owner ? personDisplayName(owner) : "Membro da equipe";
    const periods = (unavail.periods as schema.AvailabilityPeriod[]) || [];
    const periodsLabel = periods
      .map((period) => PERIOD_LABELS[period])
      .join(", ");

    items.push({
      id: `unavail-${unavail.id}`,
      type: "unavailability",
      title: isMine
        ? unavail.reason
          ? `Indisponível: ${unavail.reason}`
          : "Indisponível"
        : `Indisponível: ${ownerName}`,
      subtitle: unavail.allDay
        ? "Dia todo"
        : periodsLabel || "Períodos específicos",
      // Reasons stay private: leaders see who is unavailable, never why.
      description: isMine ? unavail.reason : null,
      startsAt,
      endsAt,
      allDay: unavail.allDay,
      color: "amber",
      href: isMine ? "/availability" : null,
      metadata: {
        isMine,
        reason: isMine ? unavail.reason : null,
        periods,
        personId: unavail.personId,
        personName: ownerName,
        departmentIds: ownerDepartmentIds,
      },
    });
  }

  // 3. Process birthdays only for the years intersecting the requested window
  const currentYear = new Date().getFullYear();
  const birthdayYears = resolveBirthdayYears(
    sqlFromDateKey,
    sqlToDateKey,
    currentYear,
  );

  if (birthdayYears.length > 0) {
    for (const p of people) {
      const bdayVal = personDisplayBirthday(p);
      if (!bdayVal) continue;

      const parts = bdayVal.split("-");
      if (parts.length < 3) continue;
      const month = Number(parts[1]);
      const day = Number(parts[2]);
      if (!month || month < 1 || month > 12 || !day || day < 1 || day > 31) {
        continue;
      }

      const deptNames =
        p.memberships
          ?.map((m) => m.department?.name)
          .filter((name): name is string => Boolean(name)) ?? [];
      const deptIds = p.memberships?.map((m) => m.departmentId) ?? [];
      const deptSubtitle =
        deptNames.length > 0 ? deptNames.join(", ") : "Sem departamento";

      const pName = personDisplayName(p);

      for (const year of birthdayYears) {
        const dateStr = resolveBirthdayDateKey(year, month, day);
        if (sqlFromDateKey && dateStr < sqlFromDateKey) continue;
        if (sqlToDateKey && dateStr > sqlToDateKey) continue;

        const startsAt = `${dateStr}T12:00:00.000Z`;
        const endsAt = `${dateStr}T23:59:59.000Z`;
        if (!overlapsBounds(startsAt, endsAt, bounds)) continue;

        items.push({
          id: `birthday-${p.id}-${year}`,
          type: "birthday",
          title: `Aniversário: ${pName}`,
          subtitle: deptSubtitle,
          description: `Aniversário de ${pName} (${deptSubtitle})`,
          startsAt,
          endsAt,
          allDay: true,
          color: "rose",
          href: `/members/${p.id}`,
          metadata: {
            personId: p.id,
            personName: pName,
            departmentName: deptSubtitle,
            departmentNames: deptNames,
            departmentIds: deptIds,
          },
        });
      }
    }
  }

  return {
    items,
    preferences,
    canViewTeamAvailability,
  };
}
