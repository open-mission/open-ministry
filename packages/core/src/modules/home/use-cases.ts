import { requireOrganizationId, requireScope, type ActorContext } from "../../shared/actor";
import type { ClockPort } from "../../shared/clock";
import type { AuthRepositoryPort } from "../auth/ports";
import type { DepartmentRepositoryPort } from "../departments/ports";
import type { EventRepositoryPort } from "../events/ports";
import type { PeopleRepositoryPort } from "../people/ports";
import type { PlanRepositoryPort } from "../plans/ports";
import type { ScheduleRepositoryPort } from "../schedules/ports";
import type { SongRepositoryPort } from "../songs/ports";
import type { HomeOverview } from "./schemas";

export interface HomeDeps {
  readonly events: EventRepositoryPort;
  readonly schedules: ScheduleRepositoryPort;
  readonly plans: PlanRepositoryPort;
  readonly songs: SongRepositoryPort;
  readonly people: PeopleRepositoryPort;
  readonly departments: DepartmentRepositoryPort;
  readonly clock: ClockPort;
  readonly auth: AuthRepositoryPort;
}

/**
 * Dados do herói da Home: equipe escalada, tons do repertório e entrada na
 * igreja. Sempre devolve listas vazias quando não há próximo culto, para a UI
 * esconder o bloco sem uma segunda chamada.
 */
export async function getHomeOverview(
  deps: HomeDeps,
  actor: ActorContext,
): Promise<HomeOverview> {
  requireScope(actor, "events:read");
  const organizationId = requireOrganizationId(actor);
  const joinedAt = await deps.auth.getMembershipJoinedAt(organizationId, actor.userId);

  const upcoming = await deps.events.list(organizationId, {
    from: deps.clock.now(),
    page: 1,
    limit: 20,
  });
  const nextService =
    upcoming.items.find((event) => event.kind === "service") ?? upcoming.items[0] ?? null;

  if (!nextService) {
    return { nextService: null, team: [], songs: [], membership: { joinedAt: joinedAt?.toISOString() ?? null } };
  }

  const [assignments, planItems] = await Promise.all([
    deps.schedules.listAssignments(organizationId, nextService.id),
    deps.plans.listItems(organizationId, nextService.id),
  ]);

  const functionNames = new Map<string, string>();
  const departmentsWithAssignments = [...new Set(assignments.map((item) => item.departmentId))];
  await Promise.all(
    departmentsWithAssignments.map(async (departmentId) => {
      const functions = await deps.departments.listFunctions(organizationId, departmentId);
      for (const fn of functions) functionNames.set(`${departmentId}:${fn.id}`, fn.name);
    }),
  );

  const personIds = [...new Set(assignments.map((item) => item.personId))];
  const people = await Promise.all(
    personIds.map((personId) => deps.people.findById(organizationId, personId)),
  );
  const nameById = new Map(
    people.filter((person) => person !== null).map((person) => [person!.id, person!.name]),
  );

  const assignedPairs = new Set(
    assignments.map((item) => `${item.departmentId}:${item.functionId}`),
  );
  const required = await deps.events.listFunctionRequirements(organizationId, nextService.id);
  let functionsTotal = 0;
  let functionsFilled = 0;
  if (required.length > 0) {
    functionsTotal = required.length;
    functionsFilled = required.filter((item) =>
      assignedPairs.has(`${item.departmentId}:${item.functionId}`),
    ).length;
  } else {
    // Sem funções explícitas do culto, vale o que o departamento define.
    const perDepartment = await Promise.all(
      nextService.departmentIds.map((departmentId) =>
        deps.departments.listFunctions(organizationId, departmentId),
      ),
    );
    const expected = new Set<string>();
    nextService.departmentIds.forEach((departmentId, index) => {
      for (const fn of perDepartment[index]) expected.add(`${departmentId}:${fn.id}`);
    });
    functionsTotal = expected.size;
    functionsFilled = [...assignedPairs].filter((pair) => expected.has(pair)).length;
  }
  const openSlots = Math.max(0, functionsTotal - functionsFilled);

  const team = assignments
    .map((assignment) => ({
      personId: assignment.personId,
      name: nameById.get(assignment.personId) ?? "Membro",
      role: functionNames.get(`${assignment.departmentId}:${assignment.functionId}`) ?? "Equipe",
      avatarUrl: null,
    }))
    .filter(
      (member, index, list) =>
        list.findIndex((item) => item.personId === member.personId) === index,
    );

  const songIds = planItems
    .filter((item) => item.type === "item" && item.songId)
    .map((item) => item.songId!) ;
  const uniqueSongIds = [...new Set(songIds)];
  const songs = await Promise.all(
    uniqueSongIds.map((songId) => deps.songs.findById(organizationId, songId)),
  );
  const planSongs = songs
    .filter((song) => song !== null)
    .map((song) => ({ songId: song!.id, title: song!.title, key: song!.tone }));

  return {
    nextService: {
      eventId: nextService.id,
      title: nextService.title,
      startsAt: nextService.startsAt.toISOString(),
      functionsTotal,
      functionsFilled,
      openSlots,
    },
    team,
    songs: planSongs,
    membership: { joinedAt: joinedAt?.toISOString() ?? null },
  };
}