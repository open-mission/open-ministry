import { trackModuleLoad } from "@/lib/telemetry/module-load";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PlusIcon } from "lucide-react";

import {
  DesktopHomeView,
  HomeSkeleton,
  MobileHomeView,
  TasksCard,
  VerseCard,
  VerseCardSkeleton,
  type HomeEventSummary,
} from "@/components/home";
import { Button } from "@/components/ui/button";
import { CreateEventDialog } from "@/components/events/create-event-dialog";
import { OnboardingChecklistCard } from "@/components/ui/empty-state";
import {
  buildBirthdayEntries,
  getTodayInSaoPaulo,
} from "@/lib/birthdays";
import { splitEvents } from "@/lib/events";
import { formatHomeDateLabel, getHomeGreeting } from "@/lib/home-greeting";
import { requireOrganizationContext } from "@/lib/organizations";
import { personDisplayName } from "@/lib/people";
import {
  getCachedVerseOfTheDay,
  type VerseOfTheDayData,
} from "@/lib/youversion";
import { loadHomeDashboard } from "@/features/home/services/home-dashboard";

export const metadata: Metadata = {
  title: "Início",
};

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  await connection();

  const { organization, session, isAdmin } = await requireOrganizationContext();
  await trackModuleLoad("home");
  const today = getTodayInSaoPaulo();
  const greeting = getHomeGreeting();
  const dateLabel = formatHomeDateLabel();

  // Inicia a busca do versículo cedo, mas a renderização acontece em um
  // limite de Suspense próprio para não bloquear o restante da home.
  const votdPromise = getCachedVerseOfTheDay();

  const {
    overview: homeOverview,
    homePeople,
    person,
    unreadAnnouncements,
    events,
    adminDepartments,
    accessibleModuleKeys,
    memberships,
    canManageOwnAvailability,
    tasks,
    departmentAgenda,
    upcomingAssignments,
    availability,
    leaderCoverage,
  } = await loadHomeDashboard({
    organizationId: organization.id,
    isAdmin,
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      image: session.user.image ?? null,
      birthday: session.user.birthday ?? null,
    },
  });

  const memberDepartmentIds = memberships.map(
    (membership) => membership.departmentId,
  );
  const ledDepartmentIds = memberships
    .filter((membership) => membership.isLeader)
    .map((membership) => membership.departmentId);
  const canManageSchedules = isAdmin || ledDepartmentIds.length > 0;

  const birthdayEntries = buildBirthdayEntries(homePeople.birthdayPeople, {
    includeAge: false,
    today,
  });

  const taskDepartments = memberships.map((membership) => ({
    id: membership.departmentId,
    name: membership.department.name,
  }));
  const taskMembers = homePeople.taskMembers;

  const { upcoming } = splitEvents(events);
  const featuredEvent = upcoming[0] ?? null;

  // Igreja recém-criada: nenhum encontro, nenhuma escala e nenhum departamento.
  // O bloco de primeiro acesso acompanha a igreja até o primeiro culto ser
  // agendado — é o último dos três passos do quadro ST.4.
  const isBrandNewChurch = isAdmin && upcoming.length === 0;

  const onboardingSteps = [
    {
      id: "create-department",
      label: `1. Departamentos iniciais criados (${adminDepartments.length})`,
      done: adminDepartments.length > 0,
      action: (
        <Link
          href="/departments"
          className="inline-flex min-h-11 items-center text-[11px] font-semibold text-santuario-pinho hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Criar departamento →
        </Link>
      ),
    },
    {
      id: "add-people",
      label: "2. Convidar primeiros voluntários",
      done: homePeople.hasPeople,
      action: (
        <Link
          href="/members"
          className="inline-flex min-h-11 items-center text-[11px] font-semibold text-santuario-pinho hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Convidar →
        </Link>
      ),
    },
    {
      id: "schedule-event",
      label: "3. Agendar o primeiro culto e escala",
      done: upcoming.length > 0,
      action: (
        <Link
          href="/events"
          className="inline-flex min-h-11 items-center text-[11px] font-semibold text-santuario-pinho hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Criar culto →
        </Link>
      ),
    },
  ];

  const onboardingDepartments = adminDepartments.map((department) => ({
    id: department.id,
    name: department.name,
  }));
  const onboardingDate = [today.year, String(today.month).padStart(2, "0"), String(today.day).padStart(2, "0")].join("-");

  const departmentEvents = departmentAgenda.map((item) => item.event);
  // Administradores acompanham a agenda geral; membros veem primeiro os
  // encontros dos seus departamentos, com fallback para a agenda da igreja.
  const homeEventsSource =
    !isAdmin && departmentEvents.length > 0 ? departmentEvents : upcoming;
  const homeEvents: HomeEventSummary[] = homeEventsSource
    .slice(0, 4)
    .map((event) => ({
      id: event.id,
      title: event.title,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      location: event.location ?? null,
    }));

  const nextAssignment = upcomingAssignments[0] ?? null;

  // "Meu serviço" da chave Meu/Líder: as escalas da própria pessoa.
  const myServices = upcomingAssignments.map((assignment) => ({
    eventId: assignment.schedule.event.id,
    title: assignment.schedule.event.title,
    startsAt: assignment.schedule.event.startsAt,
    departmentName: assignment.department.name,
    functionName: assignment.function.name,
    placeLabel: assignment.schedule.event.location ?? "",
  }));

  const displayName = person
    ? personDisplayName(person)
    : (session.user.name ?? "amigo");
  const firstName =
    displayName.trim().split(/\s+/)[0] || displayName || "amigo";

  const renderTasksCard = (variant: "card" | "folio") => (
    <TasksCard
      tasks={tasks}
      currentUserId={session.user.id}
      isAdmin={isAdmin}
      ledDepartmentIds={ledDepartmentIds}
      memberDepartmentIds={memberDepartmentIds}
      departments={taskDepartments}
      members={taskMembers}
      variant={variant}
      showEmptyState
    />
  );

  return (
    <div className="mx-auto w-full max-w-6xl pb-4">
      {isBrandNewChurch ? (
        <div className="mb-6">
          <OnboardingChecklistCard
            badge="Primeiro acesso · Igreja nova"
            title={`Bem-vindo à casa da ${organization.name}`}
            description="Sua igreja está pronta. Em 3 passos rápidos você já consegue montar a primeira escala de domingo:"
            steps={onboardingSteps}
            illustration={
              <Image
                src="/onboarding/hero.jpg"
                alt=""
                width={200}
                height={120}
                className="rounded-xl object-cover"
              />
            }
            footerAction={
              <CreateEventDialog
                departments={onboardingDepartments}
                defaultDate={onboardingDate}
                trigger={
                  <Button className="min-h-11 gap-1.5 font-semibold">
                    <PlusIcon className="size-4" aria-hidden="true" />
                    Agendar primeiro culto
                  </Button>
                }
              />
            }
          />
        </div>
      ) : null}

      <div className="lg:hidden">
        <MobileHomeView
          organizationName={organization.name}
          greeting={greeting}
          firstName={firstName}
          dateLabel={dateLabel}
          hideHeader
          nextAssignment={nextAssignment}
          featuredEvent={featuredEvent}
          canManageOwnAvailability={canManageOwnAvailability}
          availability={availability}
          canManageSchedules={canManageSchedules}
          leaderCoverage={leaderCoverage}
          myServices={myServices}
          accessibleModuleKeys={accessibleModuleKeys}
          notifications={unreadAnnouncements}
          events={homeEvents}
          tasksSlot={renderTasksCard("card")}
          verseSlot={
            <Suspense fallback={<VerseCardSkeleton variant="compact" />}>
              <VerseSection votdPromise={votdPromise} variant="compact" />
            </Suspense>
          }
        />
      </div>

      <div className="hidden lg:block">
        <DesktopHomeView
          organizationName={organization.name}
          greeting={greeting}
          firstName={firstName}
          dateLabel={dateLabel}
          overview={homeOverview}
          nextAssignment={nextAssignment}
          featuredEvent={featuredEvent}
          canManageOwnAvailability={canManageOwnAvailability}
          availability={availability}
          canManageSchedules={canManageSchedules}
          leaderCoverage={leaderCoverage}
          myServices={myServices}
          notifications={unreadAnnouncements}
          events={homeEvents}
          birthdays={birthdayEntries}
          today={today}
          headerAction={
            isAdmin ? (
              <CreateEventDialog
                departments={adminDepartments.map((department) => ({
                  id: department.id,
                  name: department.name,
                }))}
                defaultDate={[
                  today.year,
                  String(today.month).padStart(2, "0"),
                  String(today.day).padStart(2, "0"),
                ].join("-")}
                trigger={<Button>Novo culto</Button>}
              />
            ) : null
          }
          tasksSlot={renderTasksCard("folio")}
          verseSlot={
            <Suspense fallback={<VerseCardSkeleton />}>
              <VerseSection votdPromise={votdPromise} variant="folio" />
            </Suspense>
          }
        />
      </div>
    </div>
  );
}

async function VerseSection({
  votdPromise,
  variant = "full",
}: {
  votdPromise: Promise<VerseOfTheDayData>;
  variant?: "compact" | "folio" | "full";
}) {
  const verse = await votdPromise;
  return <VerseCard verse={verse} variant={variant} />;
}
