import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { ArrowLeftIcon, MapPinIcon, RepeatIcon } from "lucide-react";

import { EventActionsMenu } from "@/components/events/event-actions-menu";
import { EventTabs } from "@/components/events/event-tabs";
import { PlanEditor } from "@/components/events/plan-editor";
import { Badge } from "@/components/ui/badge";
import { PageSkeleton } from "@/components/ui/loading-state";
import { RehearsalPanel } from "@/features/rehearsals/components/rehearsal-panel";
import { listRehearsalRoster } from "@/features/rehearsals/services/rehearsal-roster";
import {
  getOrSeedDepartmentAlertRules,
  getRehearsalById,
} from "@/features/rehearsals/services/rehearsals-service";
import {
  listDepartmentOptions,
  listDepartmentsByIds,
} from "@/lib/departments";
import {
  eventDateParts,
  formatEventFullDate,
  formatEventTimeRange,
  getEvent,
  getSeriesOccurrenceCount,
  recurrenceLabel,
  summarizeFunctionCoverage,
  toInputDate,
  toInputTime,
} from "@/lib/events";
import type { EventRecord } from "@/lib/events";
import { eventKindLabels, type EventKind } from "@/lib/event-options";
import { requireOrganizationContext } from "@/lib/organizations";
import {
  formatDateToYYYYMMDD,
  getPeriodFromDate,
} from "@/lib/availability";
import { listPeopleSummary } from "@/lib/people";
import { apiV1Server } from "@/lib/api-v1-server";
import type { V1AttendanceRecord } from "@/lib/api-v1/worship-types";
import {
  buildEventUnavailability,
  type TeamAvailabilityEntry,
} from "@/lib/event-unavailability";
import { personDisplayImage } from "@/lib/person-format";
import { can, canAnyDepartment } from "@/lib/permissions/service";
import { listSongs } from "@/lib/songs";

export const metadata: Metadata = {
  title: "Culto ou evento",
};

type EventSearchParams = {
  tab?: string;
};

export default function EventPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<EventSearchParams>;
}) {
  return (
    <Suspense fallback={<EventSkeleton />}>
      <EventContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EventContent({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<EventSearchParams>;
}) {
  await connection();

  const [{ eventId }, query] = await Promise.all([params, searchParams]);
  const { organization, session, isAdmin } =
    await requireOrganizationContext();

  const event = await getEvent(organization.id, eventId);

  if (!event) {
    notFound();
  }

  const isRehearsal = event.kind === "rehearsal";
  const actingDepartmentIds = event.departments.map(
    (item) => item.departmentId,
  );

  // Ensaios têm permissão própria por departamento e não usam a agenda.
  const hasAccess = isRehearsal
    ? await canAnyDepartment("rehearsals", "read", actingDepartmentIds)
    : await can("agenda", "read");

  if (!hasAccess) {
    notFound();
  }

  const parts = eventDateParts(event.startsAt);

  if (isRehearsal) {
    const rehearsalDepartment = event.departments[0];

    if (!rehearsalDepartment) {
      notFound();
    }

    const departmentId = rehearsalDepartment.departmentId;
    const [
      rehearsal,
      songs,
      alertRules,
      canUpdateRehearsal,
      canDeleteRehearsal,
      canManageAlerts,
      roster,
      attendance,
    ] = await Promise.all([
      getRehearsalById(organization.id, event.id),
      listSongs(organization.id),
      getOrSeedDepartmentAlertRules(organization.id, departmentId),
      can("rehearsals", "updateRehearsal", { departmentId }),
      can("rehearsals", "deleteRehearsal", { departmentId }),
      can("rehearsals", "manageAlerts", { departmentId }),
      listRehearsalRoster(organization.id, departmentId),
      // Presença lida pelo contrato v1: mesma permissão da API, mesmo escopo.
      apiV1Server<V1AttendanceRecord[]>(
        `/rehearsals/${event.id}/attendance`,
      ).catch(() => [] as V1AttendanceRecord[]),
    ]);

    if (!rehearsal) {
      notFound();
    }

    const attendanceByPerson = new Map(
      attendance.map((record) => [record.personId, record.status]),
    );
    const rosterEntries = roster.map((entry) => ({
      personId: entry.personId,
      name: entry.name,
      avatarUrl: entry.avatarUrl,
      functionLabel: entry.functionLabel,
      isLeader: entry.isLeader,
      status: attendanceByPerson.get(entry.personId) ?? "pending",
    }));
    const currentRosterEntry = roster.find(
      (entry) => entry.userId === session.user.id,
    );
    // O palco lê o cronograma do evento; ensaio sem música no cronograma não
    // tem o que abrir, então a ação do quadro D.6 fica fora.
    const stageHref = (event.planItems ?? []).some((item) => item.song)
      ? `/events/${event.id}/stage`
      : null;

    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        <RehearsalPanel
          departmentId={departmentId}
          departmentName={rehearsalDepartment.department.name}
          rehearsal={rehearsal}
          songs={songs.map((song) => ({
            id: song.id,
            title: song.title,
            artist: song.artist,
            tone: song.tone,
            collection: song.collection,
            tags: song.tags,
          }))}
          alertRules={alertRules}
          canUpdate={canUpdateRehearsal}
          canDelete={canDeleteRehearsal}
          canManageAlerts={canManageAlerts}
          roster={rosterEntries}
          currentPersonId={currentRosterEntry?.personId ?? null}
          canMarkAttendance={canUpdateRehearsal}
          stageHref={stageHref}
        />
      </div>
    );
  }

  const [
    canEditEvent,
    canDeleteEvent,
    canManagePlan,
    departmentOptions,
    actingDepartments,
    people,
    unavailablePeopleMap,
    songs,
    seriesOccurrences,
  ] = await Promise.all([
    can("agenda", "updateEvent", { eventId: event.id }),
    can("agenda", "deleteEvent", { eventId: event.id }),
    can("schedules", "editPlan", { eventId: event.id }),
    listDepartmentOptions(organization.id),
    listDepartmentsByIds(organization.id, actingDepartmentIds),
    listPeopleSummary(organization.id),
    apiV1Server<TeamAvailabilityEntry[]>(
      `/availability/team?from=${formatDateToYYYYMMDD(event.startsAt)}&to=${formatDateToYYYYMMDD(event.startsAt)}`,
    )
      .then((entries) =>
        buildEventUnavailability(entries, {
          date: formatDateToYYYYMMDD(event.startsAt),
          period: getPeriodFromDate(event.startsAt),
        }),
      )
      .catch(() => ({})),
    listSongs(organization.id),
    event.seriesId
      ? getSeriesOccurrenceCount(organization.id, event.seriesId)
      : Promise.resolve(0),
  ]);
  const assignments = event.schedule?.assignments ?? [];
  const departmentAssignmentCounts = assignments.reduce<Record<string, number>>(
    (counts, assignment) => {
      counts[assignment.departmentId] =
        (counts[assignment.departmentId] ?? 0) + 1;
      return counts;
    },
    {},
  );

  const eventFunctionIdsByDept = (event.functions ?? []).reduce<
    Record<string, Set<string>>
  >((acc, item) => {
    if (!acc[item.departmentId]) {
      acc[item.departmentId] = new Set();
    }
    acc[item.departmentId].add(item.functionId);
    return acc;
  }, {});

  const eventActingDepartments = actingDepartments.map((dept) => {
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
  const defaultDuration = Math.round(
    (event.endsAt.getTime() - event.startsAt.getTime()) / 60_000,
  );
  const defaultTab = query.tab === "teams" ? "teams" : "order";

  const actions =
    canEditEvent || canDeleteEvent ? (
      <EventActionsMenu
        event={{
          id: event.id,
          title: event.title,
          description: event.description,
          kind: event.kind,
          location: event.location,
          seriesId: event.seriesId,
        }}
        departments={departmentOptions}
        selectedDepartmentIds={actingDepartmentIds}
        selectedFunctionIds={(event.functions ?? []).map(
          (fn) => fn.functionId,
        )}
        departmentAssignmentCounts={departmentAssignmentCounts}
        seriesOccurrences={seriesOccurrences}
        defaultDate={toInputDate(event.startsAt)}
        defaultTime={toInputTime(event.startsAt)}
        defaultDuration={defaultDuration}
        canEdit={canEditEvent}
        canDelete={canDeleteEvent}
      />
    ) : null;

  const functionCoverage = summarizeFunctionCoverage(
    assignments,
    event.functions ?? [],
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <EventHeader
        event={event}
        parts={parts}
        backHref="/events"
        backLabel="Cultos e eventos"
        actions={actions}
        functionCoverage={functionCoverage}
      />

      <EventTabs
        defaultTab={defaultTab}
        planItemsCount={event.planItems?.length ?? 0}
        eventId={event.id}
        departments={eventActingDepartments}
        assignments={assignments}
        currentUserId={session.user.id}
        isAdmin={isAdmin}
        unavailablePeopleMap={unavailablePeopleMap}
        plan={
          <PlanEditor
            eventId={event.id}
            eventTitle={event.title}
            startsAt={event.startsAt}
            endsAt={event.endsAt}
            planItems={event.planItems ?? []}
            people={people.map((p) => ({
              id: p.id,
              name: p.name,
              avatarUrl: personDisplayImage(p),
            }))}
            songs={songs.map((s) => ({
              id: s.id,
              title: s.title,
              artist: s.artist,
              tone: s.tone,
              capo: s.capo,
              collection: s.collection,
              tags: s.tags,
              lastEvent: s.usage?.lastEvent
                ? {
                    id: s.usage.lastEvent.eventId,
                    title: s.usage.lastEvent.eventTitle,
                    startsAt: s.usage.lastEvent.startsAt,
                  }
                : null,
              eventCount: s.usage?.eventCount,
            }))}
            canManage={canManagePlan}
          />
        }
      />
    </div>
  );
}

function EventHeader({
  event,
  parts,
  backHref,
  backLabel,
  actions,
  functionCoverage,
}: {
  event: EventRecord;
  parts: ReturnType<typeof eventDateParts>;
  backHref: string;
  backLabel: string;
  actions?: ReactNode;
  functionCoverage?: { covered: number; total: number };
}) {
  const openFunctionCount = functionCoverage
    ? Math.max(functionCoverage.total - functionCoverage.covered, 0)
    : 0;
  return (
    <div className="flex flex-col gap-8">
      <div className="hidden sm:block">
        <Link
          href={backHref}
          prefetch={true}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeftIcon className="size-4" />
          {backLabel}
        </Link>
      </div>

      <header className="flex flex-col gap-5">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="flex size-14 shrink-0 flex-col items-center justify-center rounded-xl bg-primary text-primary-foreground sm:size-20 sm:rounded-2xl">
              <span className="font-heading text-xl leading-none sm:text-3xl">
                {parts.day}
              </span>
              <span className="mt-0.5 text-[11px] font-medium tracking-[0.14em] text-primary-foreground/70 sm:mt-1">
                {parts.monthShort}
              </span>
            </div>

            <div className="relative min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2 pr-28 sm:pr-0">
                <h1 className="font-santuario-display text-[26px] leading-tight font-semibold tracking-tight text-santuario-tinta sm:text-[34px]">
                  {event.title}
                </h1>
                <Badge
                  variant={event.kind === "service" ? "secondary" : "outline"}
                  className="font-normal"
                >
                  {eventKindLabels[event.kind as EventKind] ?? event.kind}
                </Badge>
                {event.seriesId ? (
                  <Badge variant="outline" className="gap-1 font-normal">
                    <RepeatIcon className="size-3" />
                    {recurrenceLabel(
                      event.recurrence,
                      event.recurrenceInterval,
                      event.startsAt,
                    ) ?? "Série"}
                  </Badge>
                ) : null}
                {actions}
              </div>

              <Image
                src="/illustrations/sanctuary-light.png"
                alt=""
                width={112}
                height={124}
                className="absolute top-0 right-0 rounded-xl sm:hidden"
              />

              <p className="text-sm text-santuario-tinta-suave">
                {parts.weekday}, {formatEventFullDate(event.startsAt)} ·{" "}
                {formatEventTimeRange(event.startsAt, event.endsAt)}
              </p>

              {functionCoverage && functionCoverage.total > 0 ? (
                <p className="text-xs font-semibold text-santuario-tinta">
                  {functionCoverage.covered} de {functionCoverage.total}{" "}
                  {functionCoverage.total === 1
                    ? "função preenchida"
                    : "funções preenchidas"}
                  {openFunctionCount > 0 ? (
                    <span className="font-normal text-santuario-ambar">
                      {" "}
                      · {openFunctionCount}{" "}
                      {openFunctionCount === 1 ? "vaga" : "vagas"}
                    </span>
                  ) : (
                    <span className="font-normal text-santuario-pinho">
                      {" "}
                      · equipe completa
                    </span>
                  )}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-santuario-tinta-suave">
                {event.location ? (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPinIcon className="size-3.5" />
                    {event.location}
                  </span>
                ) : null}
                {event.seriesId && event.recurrenceEndsAt ? (
                  <span>
                    Repete até {formatEventFullDate(event.recurrenceEndsAt)}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <Image
            src="/illustrations/sanctuary-panoramic.png"
            alt=""
            width={224}
            height={122}
            priority
            className="hidden shrink-0 rounded-2xl lg:block"
          />
        </div>

        {event.description ? (
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {event.description}
          </p>
        ) : null}

        {event.departments.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {event.departments.map((item) => (
              <Link
                key={item.id}
                href={`/departments/${item.departmentId}`}
                prefetch={true}
                className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-secondary-foreground"
              >
                {item.department.name}
              </Link>
            ))}
          </div>
        ) : null}
      </header>
    </div>
  );
}

function EventSkeleton() {
  return <PageSkeleton variant="detail" label="Carregando detalhes do evento" />;
}
