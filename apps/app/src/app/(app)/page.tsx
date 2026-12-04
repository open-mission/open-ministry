import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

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
import { getMyAvailabilityAction } from "@/app/actions/availability";
import { listTasks } from "@/features/tasks";
import {
  getDepartmentAgenda,
  getPersonMembershipsForUser,
  getUpcomingAssignments,
} from "@/lib/agenda";
import type { MyAvailabilityResult } from "@/lib/availability";
import {
  buildBirthdayEntries,
  getTodayInSaoPaulo,
} from "@/lib/birthdays";
import { listDepartments } from "@/lib/departments";
import {
  listUpcomingEvents,
  splitEvents,
} from "@/lib/events";
import { getLeaderCoverage } from "@/features/home/services/leader-coverage";
import { formatHomeDateLabel, getHomeGreeting } from "@/lib/home-greeting";
import { apiV1Server } from "@/lib/api-v1-server";
import { getUserAccessibleModuleKeys } from "@/lib/modules/service";
import { getUnreadAnnouncements } from "@/lib/notifications";
import { requireOrganizationContext } from "@/lib/organizations";
import {
  ensurePersonForUser,
  findPersonByUserId,
  listPeopleSummary,
  personDisplayName,
} from "@/lib/people";
import { can } from "@/lib/permissions/service";
import {
  getCachedVerseOfTheDay,
  type VerseOfTheDayData,
} from "@/lib/youversion";

export const metadata: Metadata = {
  title: "Início",
};

type HomeOverview = {
  nextService: {
    eventId: string;
    title: string;
    startsAt: string;
    functionsTotal: number;
    functionsFilled: number;
    openSlots: number;
  } | null;
  team: { personId: string; name: string; role: string; avatarUrl: string | null }[];
  songs: { songId: string; title: string; key: string | null }[];
  membership: { joinedAt: string | null };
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
  const today = getTodayInSaoPaulo();
  const greeting = getHomeGreeting();
  const dateLabel = formatHomeDateLabel();
  const homeOverview = await apiV1Server<HomeOverview>("/home/overview").catch(
    () => null,
  );

  // Inicia a busca do versículo cedo, mas a renderização acontece em um
  // limite de Suspense próprio para não bloquear o restante da home.
  const votdPromise = getCachedVerseOfTheDay();

  const [
    people,
    initialPerson,
    unreadAnnouncements,
    events,
    adminDepartments,
    accessibleModuleKeys,
    memberships,
    manageOwnAvailability,
  ] = await Promise.all([
    listPeopleSummary(organization.id),
    findPersonByUserId(organization.id, session.user.id),
    getUnreadAnnouncements(organization.id, session.user.id, 5),
    listUpcomingEvents(organization.id, 8),
    isAdmin ? listDepartments(organization.id) : Promise.resolve([]),
    getUserAccessibleModuleKeys(organization.id, session.user.id, isAdmin),
    getPersonMembershipsForUser(organization.id, session.user.id),
    can("schedules", "manageOwnAvailability"),
  ]);

  const person =
    initialPerson ??
    (await ensurePersonForUser(organization.id, {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      image: session.user.image ?? null,
      birthday: session.user.birthday ?? null,
    }));

  const memberDepartmentIds = memberships.map(
    (membership) => membership.departmentId,
  );
  const ledDepartmentIds = memberships
    .filter((membership) => membership.isLeader)
    .map((membership) => membership.departmentId);

  let tasks: Awaited<ReturnType<typeof listTasks>> = [];
  let departmentAgenda: Awaited<ReturnType<typeof getDepartmentAgenda>> = [];
  let upcomingAssignments: Awaited<ReturnType<typeof getUpcomingAssignments>> =
    [];
  let availability: MyAvailabilityResult | null = null;
  const canManageOwnAvailability = manageOwnAvailability;

  if (person) {
    // A disponibilidade é opcional: só é consultada para quem pode gerenciá-la.
    [tasks, departmentAgenda, upcomingAssignments, availability] =
      await Promise.all([
        listTasks({
          organizationId: organization.id,
          userId: session.user.id,
          isAdmin,
          ledDepartmentIds,
          memberDepartmentIds,
          filter: { status: "active", tab: "personal" },
        }),
        getDepartmentAgenda(organization.id, person.id, 6),
        getUpcomingAssignments(organization.id, person.id, 3),
        canManageOwnAvailability
          ? getMyAvailabilityAction().catch(() => null)
          : Promise.resolve(null),
      ]);
  }

  // Preserva a privacidade dos membros: administradores veem todas as pessoas,
  // demais perfis veem a si mesmos e pessoas dos seus departamentos.
  const visiblePeople = isAdmin
    ? people
    : people.filter(
        (personRecord) =>
          personRecord.id === person?.id ||
          personRecord.memberships.some((membership) =>
            memberDepartmentIds.includes(membership.departmentId),
          ),
      );

  const birthdayEntries = buildBirthdayEntries(visiblePeople, {
    includeAge: false,
    today,
  });

  const taskDepartments = memberships.map((membership) => ({
    id: membership.departmentId,
    name: membership.department.name,
  }));
  const taskMembers = visiblePeople
    .filter((personRecord) =>
      Boolean(personRecord.userId || personRecord.user?.id),
    )
    .map((personRecord) => ({
      id: personRecord.id,
      userId: personRecord.userId ?? personRecord.user?.id ?? "",
      personId: personRecord.id,
      name: personDisplayName(personRecord),
      email: personRecord.email ?? personRecord.user?.email ?? null,
    }));

  const { upcoming } = splitEvents(events);
  const featuredEvent = upcoming[0] ?? null;

  // Igreja recém-criada: nenhum encontro, nenhuma escala e nenhum departamento.
  const isBrandNewChurch =
    isAdmin &&
    upcoming.length === 0 &&
    upcomingAssignments.length === 0 &&
    adminDepartments.length === 0;

  const onboardingSteps = [
    {
      id: "create-department",
      label: "Crie o primeiro departamento",
      done: adminDepartments.length > 0,
      action: (
        <Button asChild size="sm" variant="outline" className="min-h-9">
          <Link href="/departments">Criar departamento</Link>
        </Button>
      ),
    },
    {
      id: "add-people",
      label: "Adicione as pessoas da igreja",
      done: people.length > 0,
      action: (
        <Button asChild size="sm" variant="outline" className="min-h-9">
          <Link href="/members">Adicionar pessoas</Link>
        </Button>
      ),
    },
    {
      id: "schedule-event",
      label: "Agende o primeiro encontro",
      done: upcoming.length > 0,
      action: (
        <Button asChild size="sm" variant="outline" className="min-h-9">
          <Link href="/events">Agendar encontro</Link>
        </Button>
      ),
    },
  ];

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

  const canManageSchedules = isAdmin || ledDepartmentIds.length > 0;
  const leaderCoverage = canManageSchedules
    ? await getLeaderCoverage(organization.id, {
        isAdmin,
        ledDepartmentIds,
      }).catch(() => null)
    : null;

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
            title="Vamos preparar sua igreja"
            description="Comece pelos passos essenciais para organizar a comunidade e acompanhar os primeiros encontros."
            steps={onboardingSteps}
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
