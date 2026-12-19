import "server-only";

import { apiV1Server } from "@/lib/api-v1-server";
import { remember } from "@/lib/cache";
import {
  getAgendaForDepartments,
  getPersonMembershipsForUser,
  type AgendaEvent,
} from "@/lib/agenda";
import { getWeeklyAvailabilityForPerson } from "@/lib/availability-service";
import { listDepartmentOptions } from "@/lib/departments";
import { listUpcomingEvents } from "@/lib/events";
import {
  ensurePersonForUser,
  getHomePeopleData,
} from "@/lib/people";
import { getUserAccessibleModuleKeys } from "@/lib/modules/service";
import { getUnreadAnnouncements } from "@/lib/notifications";
import { can } from "@/lib/permissions/service";
import { listTasks } from "@/features/tasks";
import { getLeaderCoverage } from "@/features/home/services/leader-coverage";
import { getHomeUpcomingAssignments } from "@/features/home/services/home-upcoming-assignments";
import type { LeaderCoverageData } from "@/features/home/lib/leader-coverage-types";

export type HomeOverview = {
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

type HomePerson = Awaited<ReturnType<typeof ensurePersonForUser>>;
type HomeMemberships = Awaited<ReturnType<typeof getPersonMembershipsForUser>>;
type HomeEvents = Awaited<ReturnType<typeof listUpcomingEvents>>;
type HomeTasks = Awaited<ReturnType<typeof listTasks>>;
type HomeUpcomingAssignments = Awaited<
  ReturnType<typeof getHomeUpcomingAssignments>
>;
type HomeAdministrative = Awaited<ReturnType<typeof listDepartmentOptions>>;
type HomeAccessibleModules = Awaited<ReturnType<typeof getUserAccessibleModuleKeys>>;
type HomeUnreadAnnouncements = Awaited<ReturnType<typeof getUnreadAnnouncements>>;
type HomePeople = Awaited<ReturnType<typeof getHomePeopleData>>;
type HomeAgenda = AgendaEvent[];
type HomeAvailability = Awaited<
  ReturnType<typeof getWeeklyAvailabilityForPerson>
>;

export type HomeDashboardUser = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  birthday?: string | null;
};

export type HomeDashboardInput = {
  organizationId: string;
  isAdmin: boolean;
  user: HomeDashboardUser;
};

export type HomeDashboardData = {
  overview: HomeOverview | null;
  homePeople: HomePeople;
  person: HomePerson;
  unreadAnnouncements: HomeUnreadAnnouncements;
  events: HomeEvents;
  adminDepartments: HomeAdministrative;
  accessibleModuleKeys: HomeAccessibleModules;
  memberships: HomeMemberships;
  canManageOwnAvailability: boolean;
  tasks: HomeTasks;
  departmentAgenda: HomeAgenda;
  upcomingAssignments: HomeUpcomingAssignments;
  availability: HomeAvailability | null;
  leaderCoverage: LeaderCoverageData | null;
};

function memberDepartmentIds(memberships: HomeMemberships) {
  return memberships.map((membership) => membership.departmentId);
}

function ledDepartmentIds(memberships: HomeMemberships) {
  return memberships
    .filter((membership) => membership.isLeader)
    .map((membership) => membership.departmentId);
}

/**
 * Orquestra as leituras da Home com o menor encadeamento possível:
 *
 * - as consultas independentes partem juntas;
 * - cada grupo dependente começa assim que sua própria dependência resolve,
 *   sem esperar pelo lote inteiro (em especial o próximo compromisso/escala);
 * - o que depende de permissão só é buscado quando o usuário pode usar.
 */
export async function loadHomeDashboard(
  input: HomeDashboardInput,
): Promise<HomeDashboardData> {
  const { organizationId, isAdmin, user } = input;
  const userId = user.id;

  const eventsPromise = listUpcomingEvents(organizationId, 12);
  const membershipsPromise = getPersonMembershipsForUser(organizationId, userId);
  const personPromise = ensurePersonForUser(organizationId, {
    id: userId,
    name: user.name,
    email: user.email,
    image: user.image ?? null,
    birthday: user.birthday ?? null,
  });
  const overviewPromise = remember(
    `org:${organizationId}:home:overview:u:${userId}`,
    30,
    () => apiV1Server<HomeOverview>("/home/overview"),
    [
      `events:${organizationId}`,
      `schedules:${organizationId}`,
      `songs:${organizationId}`,
      `departments:${organizationId}`,
      `people:${organizationId}`,
    ],
  ).catch(() => null);
  const homePeoplePromise = getHomePeopleData(organizationId, { userId, isAdmin });
  const unreadAnnouncementsPromise = getUnreadAnnouncements(organizationId, userId, 5);
  const adminDepartmentsPromise = isAdmin
    ? listDepartmentOptions(organizationId)
    : Promise.resolve([] as HomeAdministrative);
  const accessibleModuleKeysPromise = getUserAccessibleModuleKeys(
    organizationId,
    userId,
    isAdmin,
  );
  const manageOwnAvailabilityPromise = can("schedules", "manageOwnAvailability");

  // A cobertura de liderança depende apenas dos vínculos (para saber quem
  // lidera) e da agenda. A carga mensal interna começa assim que o serviço é
  // acionado, em paralelo com os eventos ainda pendentes.
  const leaderCoveragePromise: Promise<LeaderCoverageData | null> = isAdmin
    ? remember(
        `org:${organizationId}:home:leader-coverage:admin`,
        30,
        () =>
          getLeaderCoverage(
            organizationId,
            { isAdmin: true, ledDepartmentIds: [] },
            { upcomingEvents: eventsPromise },
          ),
        [
          `events:${organizationId}`,
          `schedules:${organizationId}`,
          `departments:${organizationId}`,
          `people:${organizationId}`,
          `availability:${organizationId}`,
        ],
      ).catch(() => null)
    : membershipsPromise.then((memberships) => {
        const ledIds = ledDepartmentIds(memberships);
        if (ledIds.length === 0) {
          return null;
        }
        const scopeKey = [...ledIds].sort().join(",");
        return remember(
          `org:${organizationId}:home:leader-coverage:leader:${scopeKey}`,
          30,
          () =>
            getLeaderCoverage(
              organizationId,
              { isAdmin: false, ledDepartmentIds: ledIds },
              { upcomingEvents: eventsPromise },
            ),
          [
            `events:${organizationId}`,
            `schedules:${organizationId}`,
            `departments:${organizationId}`,
            `people:${organizationId}`,
            `availability:${organizationId}`,
          ],
        ).catch(() => null);
      });

  // Tarefas dependem apenas dos vínculos departamentais, não do cadastro de
  // pessoa; por isso não esperam pelo restante do primeiro lote.
  const tasksPromise = membershipsPromise.then((memberships) =>
    listTasks({
      organizationId,
      userId,
      isAdmin,
      ledDepartmentIds: ledDepartmentIds(memberships),
      memberDepartmentIds: memberDepartmentIds(memberships),
      filter: { status: "active", tab: "personal" },
    }),
  );

  // A agenda departamental só é usada para membros (admins acompanham a agenda
  // geral). Aproveita os vínculos já carregados em vez de consultá-los de novo.
  const departmentAgendaPromise = isAdmin
    ? Promise.resolve([] as HomeAgenda)
    : Promise.all([personPromise, membershipsPromise]).then(
        ([person, memberships]) => {
          const departmentIds = memberDepartmentIds(memberships);
          if (!person || departmentIds.length === 0) {
            return [];
          }
          return getAgendaForDepartments(
            organizationId,
            departmentIds,
            6,
          );
        },
      );

  // Próximo compromisso/escala: começa assim que a pessoa (ou seu cadastro
  // garantido) resolve, sem ficar atrás de overview, pessoas ou avisos.
  const upcomingAssignmentsPromise = personPromise.then((person) =>
    person
      ? remember(
          `org:${organizationId}:home:upcoming-assignments:${person.id}:3`,
          30,
          () => getHomeUpcomingAssignments(organizationId, person.id, 3),
          [`events:${organizationId}`, `schedules:${organizationId}`],
        )
      : [],
  );

  // Disponibilidade é opcional e só existe para quem tem a permissão; usa o
  // mesmo cadastro já garantido acima, sem chamar a server action inteira.
  const availabilityPromise = Promise.all([
    manageOwnAvailabilityPromise,
    personPromise,
  ]).then(([canManage, person]) => {
    if (!canManage || !person) {
      return null;
    }
    return getWeeklyAvailabilityForPerson(organizationId, person.id).catch(
      () => null,
    );
  });

  const [
    overview,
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
  ] = await Promise.all([
    overviewPromise,
    homePeoplePromise,
    personPromise,
    unreadAnnouncementsPromise,
    eventsPromise,
    adminDepartmentsPromise,
    accessibleModuleKeysPromise,
    membershipsPromise,
    manageOwnAvailabilityPromise,
    tasksPromise,
    departmentAgendaPromise,
    upcomingAssignmentsPromise,
    availabilityPromise,
    leaderCoveragePromise,
  ]);

  return {
    overview,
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
  };
}
