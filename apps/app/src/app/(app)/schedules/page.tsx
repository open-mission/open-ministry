import { trackModuleLoad } from "@/lib/telemetry/module-load";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { DomainSubtabs } from "@/components/app/domain-subtabs-server";
import { ClipboardListIcon } from "lucide-react";

import { MemberSchedules } from "@/components/app/member-schedules";
import { PageInfo } from "@/components/app/page-info";
import { projectScheduleSummaries } from "@/components/schedules/schedule-summary";
import { SchedulesResults } from "@/components/schedules/schedules-results";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getPersonAssignments,
  splitAssignments,
} from "@/lib/agenda";
import { listDepartments } from "@/lib/departments";
import {
  buildDepartmentCoverage,
  listEvents,
  splitEvents,
} from "@/lib/events";
import { requireOrganizationContext } from "@/lib/organizations";
import { findPersonByUserId } from "@/lib/people";
import { can } from "@/lib/permissions/service";

export const metadata: Metadata = {
  title: "Escalas",
};

export default function SchedulesPage() {
  return (
    <Suspense fallback={<SchedulesSkeleton />}>
      <SchedulesContent />
    </Suspense>
  );
}

async function SchedulesContent() {
  await connection();

  const [{ organization, session, isAdmin }, hasAccess] = await Promise.all([
    requireOrganizationContext(),
    can("schedules", "read"),
  ]);
  if (!hasAccess) {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col items-center justify-center gap-4 py-16 text-center">
        <div className="space-y-1.5">
          <h1 className="font-heading text-2xl font-bold tracking-tight">
            Módulo de Escalas não disponível
          </h1>
          <p className="max-w-md text-sm text-muted-foreground">
            O módulo de Escalas não está liberado para sua igreja ou departamento.
          </p>
        </div>
      </div>
    );
  }

  await trackModuleLoad("schedules");
  if (!isAdmin) {
    const person = await findPersonByUserId(
      organization.id,
      session.user.id,
    );
    const assignments = person
      ? await getPersonAssignments(organization.id, person.id)
      : [];
    const { upcoming, past } = splitAssignments(assignments);

    return (
      <MemberSchedules
        organizationName={organization.name}
        upcoming={upcoming}
        past={past}
      />
    );
  }

  const [events, departments] = await Promise.all([
    listEvents(organization.id),
    listDepartments(organization.id),
  ]);
  const { upcoming, past } = splitEvents(events);
  const departmentOptions = departments.map((department) => ({
    id: department.id,
    name: department.name,
  }));
  const coverageBoard = buildDepartmentCoverage(upcoming, departmentOptions);
  const projectedUpcoming = projectScheduleSummaries(upcoming);
  const projectedPast = projectScheduleSummaries(past);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 min-w-0">
      <DomainSubtabs domain="cultos" />
      <header className="space-y-2">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-santuario-tinta-suave uppercase">
          Cultos &amp; escalas · {organization.name}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-santuario-display text-[30px] leading-tight font-semibold tracking-tight text-santuario-tinta">
            Escalas
          </h1>
          <PageInfo
            title="Escalas"
            triggerLabel="Como funciona"
            description={
              <>
                Acompanhe quem serve em cada encontro de{" "}
                <span className="font-medium text-foreground">
                  {organization.name}
                </span>
                . Cada função é considerada coberta quando tem pelo menos uma
                pessoa escalada. As escalas anteriores ficam no histórico.
              </>
            }
          />
        </div>
      </header>

      {events.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed px-6 py-16 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <ClipboardListIcon className="size-6" />
          </span>
          <div className="max-w-sm space-y-1.5">
            <p className="font-heading text-xl tracking-tight">
              Nenhuma escala ainda
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Crie um culto ou evento e selecione os departamentos que vão
              atuar. A escala de cada encontro aparece aqui.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/calendar">Ver a agenda</Link>
          </Button>
        </div>
      ) : (
        <SchedulesResults
          upcoming={projectedUpcoming}
          past={projectedPast}
          departments={departmentOptions}
          coverageBoard={coverageBoard}
        />
      )}
    </div>
  );
}

function SchedulesSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-8" aria-hidden>
      <Skeleton className="h-10 w-48" />
      <div className="space-y-3">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
    </div>
  );
}
