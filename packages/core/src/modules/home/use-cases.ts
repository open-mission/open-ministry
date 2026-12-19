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
  const [joinedAt, upcoming] = await Promise.all([
    deps.auth.getMembershipJoinedAt(organizationId, actor.userId),
    deps.events.list(organizationId, {
      from: deps.clock.now(),
      page: 1,
      limit: 20,
    }),
  ]);
  const nextService =
    upcoming.items.find((event) => event.kind === "service") ?? upcoming.items[0] ?? null;

  if (!nextService) {
    return { nextService: null, team: [], songs: [], membership: { joinedAt: joinedAt?.toISOString() ?? null } };
  }

  const [assignments, planItems, required] = await Promise.all([
    deps.schedules.listAssignments(organizationId, nextService.id),
    deps.plans.listItems(organizationId, nextService.id),
    deps.events.listFunctionRequirements(organizationId, nextService.id),
  ]);

  const departmentsToFetch = [
    ...new Set([
      ...assignments.map((item) => item.departmentId),
      ...(required.length === 0 ? nextService.departmentIds : []),
    ]),
  ];
  const personIds = [...new Set(assignments.map((item) => item.personId))];
  const uniqueSongIds = [
    ...new Set(
      planItems
        .filter((item) => item.type === "item" && item.songId)
        .map((item) => item.songId!),
    ),
  ];

  const [departmentFunctionLists, people, songs] = await Promise.all([
    Promise.all(
      departmentsToFetch.map(async (departmentId) => ({
        departmentId,
        functions: await deps.departments.listFunctions(organizationId, departmentId),
      })),
    ),
    Promise.all(
      personIds.map((personId) => deps.people.findById(organizationId, personId)),
    ),
    Promise.all(
      uniqueSongIds.map((songId) => deps.songs.findById(organizationId, songId)),
    ),
  ]);

  const functionNames = new Map<string, string>();
  const functionsByDepartment = new Map<string, typeof departmentFunctionLists[number]["functions"]>();
  for (const entry of departmentFunctionLists) {
    functionsByDepartment.set(entry.departmentId, entry.functions);
    for (const fn of entry.functions) {
      functionNames.set(`${entry.departmentId}:${fn.id}`, fn.name);
    }
  }

  const nameById = new Map(
    people.filter((person) => person !== null).map((person) => [person!.id, person!.name]),
  );

  const assignedPairs = new Set(
    assignments.map((item) => `${item.departmentId}:${item.functionId}`),
  );
  let functionsTotal = 0;
  let functionsFilled = 0;
  if (required.length > 0) {
    functionsTotal = required.length;
    functionsFilled = required.filter((item) =>
      assignedPairs.has(`${item.departmentId}:${item.functionId}`),
    ).length;
  } else {
    // Sem funções explícitas do culto, vale o que o departamento define.
    const expected = new Set<string>();
    for (const departmentId of nextService.departmentIds) {
      for (const fn of functionsByDepartment.get(departmentId) ?? []) {
        expected.add(`${departmentId}:${fn.id}`);
      }
    }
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