import { beforeEach, describe, expect, it, mock } from "bun:test";

mock.module("server-only", () => ({}));

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

type Deferred<T> = ReturnType<typeof createDeferred<T>>;

const state = {
  calls: [] as string[],
  tasksCalls: [] as Array<Record<string, unknown>>,
  upcomingAssignmentCalls: [] as Array<[string, string, number]>,
  availabilityCalls: [] as Array<[string, string]>,
  agendaCalls: [] as Array<[string, string[], number]>,
  leaderCoverageCalls: [] as Array<{
    organizationId: string;
    actor: { isAdmin: boolean; ledDepartmentIds: string[] };
    options?: { upcomingEvents?: unknown };
  }>,
  adminDepartmentCalls: 0,
  ensurePersonCalls: [] as Array<Record<string, unknown>>,

  overviewDeferred: null as Deferred<unknown> | null,
  homePeopleDeferred: null as Deferred<unknown> | null,
  personDeferred: null as Deferred<unknown> | null,
  unreadDeferred: null as Deferred<unknown> | null,
  eventsDeferred: null as Deferred<unknown> | null,
  membershipsDeferred: null as Deferred<unknown> | null,
  modulesDeferred: null as Deferred<unknown> | null,
  canDeferred: null as Deferred<boolean> | null,
  adminDepartmentsDeferred: null as Deferred<unknown> | null,
  tasksDeferred: null as Deferred<unknown> | null,
  upcomingAssignmentsDeferred: null as Deferred<unknown> | null,
  availabilityDeferred: null as Deferred<unknown> | null,
  agendaDeferred: null as Deferred<unknown> | null,
  leaderCoverageDeferred: null as Deferred<unknown> | null,

  overviewValue: { nextService: null, team: [], songs: [], membership: { joinedAt: null } },
  homePeopleValue: { birthdayPeople: [], taskMembers: [], hasPeople: true },
  personValue: { id: "person-1", name: "Ana" },
  unreadValue: [] as unknown[],
  eventsValue: [] as unknown[],
  membershipsValue: [] as unknown[],
  modulesValue: [] as unknown[],
  canValue: true,
  adminDepartmentsValue: [] as unknown[],
  tasksValue: [] as unknown[],
  upcomingAssignmentsValue: [] as unknown[],
  availabilityValue: { hasSaved: false },
  agendaValue: [] as unknown[],
  leaderCoverageValue: { services: [], volunteers: [] },

  reset() {
    this.calls = [];
    this.tasksCalls = [];
    this.upcomingAssignmentCalls = [];
    this.availabilityCalls = [];
    this.agendaCalls = [];
    this.leaderCoverageCalls = [];
    this.adminDepartmentCalls = 0;
    this.ensurePersonCalls = [];

    this.overviewDeferred = null;
    this.homePeopleDeferred = null;
    this.personDeferred = null;
    this.unreadDeferred = null;
    this.eventsDeferred = null;
    this.membershipsDeferred = null;
    this.modulesDeferred = null;
    this.canDeferred = null;
    this.adminDepartmentsDeferred = null;
    this.tasksDeferred = null;
    this.upcomingAssignmentsDeferred = null;
    this.availabilityDeferred = null;
    this.agendaDeferred = null;
    this.leaderCoverageDeferred = null;

    this.overviewValue = {
      nextService: null,
      team: [],
      songs: [],
      membership: { joinedAt: null },
    };
    this.homePeopleValue = { birthdayPeople: [], taskMembers: [], hasPeople: true };
    this.personValue = { id: "person-1", name: "Ana" };
    this.unreadValue = [];
    this.eventsValue = [];
    this.membershipsValue = [];
    this.modulesValue = [];
    this.canValue = true;
    this.adminDepartmentsValue = [];
    this.tasksValue = [];
    this.upcomingAssignmentsValue = [];
    this.availabilityValue = { hasSaved: false };
    this.agendaValue = [];
    this.leaderCoverageValue = { services: [], volunteers: [] };
  },
};

function record(name: string) {
  state.calls.push(name);
}

mock.module("@/lib/cache", () => ({
  remember: async <T,>(_key: string, _ttl: number, fn: () => Promise<T>) => fn(),
}));

mock.module("@/lib/api-v1-server", () => ({
  apiV1Server: async () => {
    record("overview");
    return state.overviewDeferred?.promise ?? state.overviewValue;
  },
}));

mock.module("@/lib/agenda", () => ({
  getPersonMembershipsForUser: async () => {
    record("memberships");
    return state.membershipsDeferred?.promise ?? state.membershipsValue;
  },
  getUpcomingAssignments: async (
    organizationId: string,
    personId: string,
    limit: number,
  ) => {
    record("upcoming");
    state.upcomingAssignmentCalls.push([organizationId, personId, limit]);
    return (
      state.upcomingAssignmentsDeferred?.promise ??
      state.upcomingAssignmentsValue
    );
  },
  getAgendaForDepartments: async (
    organizationId: string,
    departmentIds: string[],
    limit: number,
  ) => {
    record("agenda");
    state.agendaCalls.push([organizationId, departmentIds, limit]);
    return state.agendaDeferred?.promise ?? state.agendaValue;
  },
}));

mock.module("@/lib/departments", () => ({
  listDepartmentOptions: async () => {
    record("adminDepartments");
    state.adminDepartmentCalls += 1;
    return (
      state.adminDepartmentsDeferred?.promise ?? state.adminDepartmentsValue
    );
  },
}));

mock.module("@/lib/events", () => ({
  listUpcomingEvents: () => {
    record("events");
    return state.eventsDeferred?.promise ?? state.eventsValue;
  },
}));

mock.module("@/lib/people", () => ({
  ensurePersonForUser: async (
    _organizationId: string,
    user: Record<string, unknown>,
  ) => {
    record("person");
    state.ensurePersonCalls.push(user);
    return state.personDeferred?.promise ?? state.personValue;
  },
  getHomePeopleData: async () => {
    record("homePeople");
    return state.homePeopleDeferred?.promise ?? state.homePeopleValue;
  },
}));

mock.module("@/lib/modules/service", () => ({
  getUserAccessibleModuleKeys: async () => {
    record("modules");
    return state.modulesDeferred?.promise ?? state.modulesValue;
  },
}));

mock.module("@/lib/notifications", () => ({
  getUnreadAnnouncements: async () => {
    record("unread");
    return state.unreadDeferred?.promise ?? state.unreadValue;
  },
}));

mock.module("@/lib/permissions/service", () => ({
  can: async () => {
    record("can");
    return state.canDeferred?.promise ?? state.canValue;
  },
}));

mock.module("@/features/tasks", () => ({
  listTasks: async (options: Record<string, unknown>) => {
    record("tasks");
    state.tasksCalls.push(options);
    return state.tasksDeferred?.promise ?? state.tasksValue;
  },
}));

mock.module("@/features/home/services/leader-coverage", () => ({
  getLeaderCoverage: async (
    organizationId: string,
    actor: { isAdmin: boolean; ledDepartmentIds: string[] },
    options?: { upcomingEvents?: unknown },
  ) => {
    record("leaderCoverage");
    state.leaderCoverageCalls.push({ organizationId, actor, options });
    return state.leaderCoverageDeferred?.promise ?? state.leaderCoverageValue;
  },
}));

mock.module("@/features/home/services/home-upcoming-assignments", () => ({
  getHomeUpcomingAssignments: async (
    organizationId: string,
    personId: string,
    limit: number,
  ) => {
    record("upcoming");
    state.upcomingAssignmentCalls.push([organizationId, personId, limit]);
    return (
      state.upcomingAssignmentsDeferred?.promise ??
      state.upcomingAssignmentsValue
    );
  },
}));

mock.module("@/lib/availability-service", () => ({
  getWeeklyAvailabilityForPerson: async (
    organizationId: string,
    personId: string,
  ) => {
    record("availability");
    state.availabilityCalls.push([organizationId, personId]);
    return state.availabilityDeferred?.promise ?? state.availabilityValue;
  },
}));

const { loadHomeDashboard } = await import(
  "@/features/home/services/home-dashboard"
);

const baseInput = {
  organizationId: "org-1",
  isAdmin: false,
  user: {
    id: "user-1",
    name: "Ana",
    email: "ana@church.org",
    image: null,
    birthday: "1990-03-10",
  },
};

function settleMicrotasks() {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

describe("loadHomeDashboard", () => {
  beforeEach(() => {
    state.reset();
  });

  it("libera cada grupo dependente assim que sua dependência resolve, sem esperar o lote inteiro", async () => {
    const overviewDeferred = createDeferred<unknown>();
    const homePeopleDeferred = createDeferred<unknown>();
    const unreadDeferred = createDeferred<unknown>();
    const eventsDeferred = createDeferred<unknown>();
    const modulesDeferred = createDeferred<unknown>();
    const membershipsDeferred = createDeferred<unknown>();
    const personDeferred = createDeferred<unknown>();
    const canDeferred = createDeferred<boolean>();
    const tasksDeferred = createDeferred<unknown>();
    const upcomingDeferred = createDeferred<unknown>();
    const availabilityDeferred = createDeferred<unknown>();
    const agendaDeferred = createDeferred<unknown>();
    const leaderCoverageDeferred = createDeferred<unknown>();

    state.overviewDeferred = overviewDeferred;
    state.homePeopleDeferred = homePeopleDeferred;
    state.unreadDeferred = unreadDeferred;
    state.eventsDeferred = eventsDeferred;
    state.modulesDeferred = modulesDeferred;
    state.membershipsDeferred = membershipsDeferred;
    state.personDeferred = personDeferred;
    state.canDeferred = canDeferred;
    state.tasksDeferred = tasksDeferred;
    state.upcomingAssignmentsDeferred = upcomingDeferred;
    state.availabilityDeferred = availabilityDeferred;
    state.agendaDeferred = agendaDeferred;
    state.leaderCoverageDeferred = leaderCoverageDeferred;

    const pending = loadHomeDashboard(baseInput);

    // Todas as raízes independentes saíram antes de qualquer await.
    expect(state.calls).toEqual(
      expect.arrayContaining([
        "events",
        "memberships",
        "person",
        "overview",
        "homePeople",
        "unread",
        "modules",
        "can",
      ]),
    );
    expect(state.adminDepartmentCalls).toBe(0);
    expect(state.tasksCalls).toHaveLength(0);
    expect(state.leaderCoverageCalls).toHaveLength(0);
    expect(state.upcomingAssignmentCalls).toHaveLength(0);
    expect(state.availabilityCalls).toHaveLength(0);
    expect(state.agendaCalls).toHaveLength(0);
    expect(state.ensurePersonCalls).toEqual([
      {
        id: "user-1",
        name: "Ana",
        email: "ana@church.org",
        image: null,
        birthday: "1990-03-10",
      },
    ]);

    // Vínculos resolvem enquanto overview/eventos ainda estão pendentes.
    membershipsDeferred.resolve([
      {
        departmentId: "dept-1",
        isLeader: true,
        department: { name: "Louvor" },
      },
    ]);
    await settleMicrotasks();

    expect(state.tasksCalls).toHaveLength(1);
    expect(state.tasksCalls[0]).toMatchObject({
      organizationId: "org-1",
      userId: "user-1",
      isAdmin: false,
      ledDepartmentIds: ["dept-1"],
      memberDepartmentIds: ["dept-1"],
    });
    expect(state.leaderCoverageCalls).toHaveLength(1);
    expect(state.leaderCoverageCalls[0]?.actor).toEqual({
      isAdmin: false,
      ledDepartmentIds: ["dept-1"],
    });
    expect(state.leaderCoverageCalls[0]?.options?.upcomingEvents).toBe(
      eventsDeferred.promise,
    );
    expect(state.upcomingAssignmentCalls).toHaveLength(0);
    expect(state.availabilityCalls).toHaveLength(0);
    expect(state.agendaCalls).toHaveLength(0);

    // Cadastro e permissão resolvem sem esperar overview/pessoas/eventos.
    personDeferred.resolve(state.personValue);
    canDeferred.resolve(true);
    await settleMicrotasks();

    expect(state.upcomingAssignmentCalls).toEqual([
      ["org-1", "person-1", 3],
    ]);
    expect(state.availabilityCalls).toEqual([["org-1", "person-1"]]);
    expect(state.agendaCalls).toEqual([
      ["org-1", ["dept-1"], 6],
    ]);

    eventsDeferred.resolve(state.eventsValue);
    overviewDeferred.resolve(state.overviewValue);
    homePeopleDeferred.resolve(state.homePeopleValue);
    unreadDeferred.resolve(state.unreadValue);
    modulesDeferred.resolve(state.modulesValue);
    tasksDeferred.resolve(state.tasksValue);
    upcomingDeferred.resolve(state.upcomingAssignmentsValue);
    availabilityDeferred.resolve(state.availabilityValue);
    agendaDeferred.resolve(state.agendaValue);
    leaderCoverageDeferred.resolve(state.leaderCoverageValue);

    const result = await pending;

    expect(result.person).toBe(state.personValue as never);
    expect(result.tasks).toEqual(state.tasksValue as never);
    expect(result.events).toEqual(state.eventsValue as never);
    expect(result.canManageOwnAvailability).toBe(true);
    expect(result.availability).toEqual(state.availabilityValue as never);
    expect(result.departmentAgenda).toEqual(state.agendaValue as never);
    expect(result.leaderCoverage).toEqual(
      state.leaderCoverageValue as never,
    );
  });

  it("para admin inicia cobertura, carrega departamentos e não busca agenda departamental", async () => {
    state.membershipsValue = [];
    state.canValue = false;

    const pending = loadHomeDashboard({ ...baseInput, isAdmin: true });

    // Cobertura e departamentos já começaram sem esperar vínculos ou agenda.
    expect(state.leaderCoverageCalls).toHaveLength(1);
    expect(state.leaderCoverageCalls[0]?.actor).toEqual({
      isAdmin: true,
      ledDepartmentIds: [],
    });
    expect(state.adminDepartmentCalls).toBe(1);

    const result = await pending;

    expect(result.leaderCoverage).toEqual(state.leaderCoverageValue as never);
    expect(result.adminDepartments).toEqual(state.adminDepartmentsValue as never);
    expect(state.agendaCalls).toHaveLength(0);
    expect(state.availabilityCalls).toHaveLength(0);
    expect(state.upcomingAssignmentCalls).toEqual([
      ["org-1", "person-1", 3],
    ]);
  });

  it("membro sem liderança não busca cobertura e, sem permissão, não busca disponibilidade", async () => {
    state.membershipsValue = [
      {
        departmentId: "dept-2",
        isLeader: false,
        department: { name: "Infantil" },
      },
    ];
    state.canValue = false;

    const result = await loadHomeDashboard(baseInput);

    expect(state.leaderCoverageCalls).toHaveLength(0);
    expect(state.availabilityCalls).toHaveLength(0);
    expect(state.agendaCalls).toEqual([["org-1", ["dept-2"], 6]]);
    expect(result.canManageOwnAvailability).toBe(false);
    expect(result.availability).toBeNull();
    expect(result.leaderCoverage).toBeNull();
  });

  it("não busca agenda departamental quando o membro não tem vínculos", async () => {
    state.membershipsValue = [];

    await loadHomeDashboard(baseInput);

    expect(state.agendaCalls).toHaveLength(0);
    expect(state.tasksCalls).toHaveLength(1);
    expect(state.tasksCalls[0]).toMatchObject({
      memberDepartmentIds: [],
      ledDepartmentIds: [],
    });
  });
});
