import { beforeEach, describe, expect, it, mock } from "bun:test";

mock.module("server-only", () => ({}));

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

type LeaderEvent = {
  id: string;
  kind: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  departments: Array<{
    departmentId: string;
    department: {
      name: string;
      functions: Array<{ id: string; name: string }>;
    };
  }>;
  functions: Array<{ departmentId: string; functionId: string }>;
  schedule: {
    assignments: Array<{
      personId: string;
      departmentId: string;
      functionId: string;
    }>;
  };
};

const state = {
  listUpcomingCalls: [] as Array<{ organizationId: string; limit?: number }>,
  membersCalls: 0,
  loadRowsCalls: 0,
  availabilityCalls: [] as string[],
  upcomingEvents: [] as LeaderEvent[],
  members: [] as unknown[],
  loadRows: [] as Array<{ personId: string; startsAt: Date }>,
  availabilityEntries: [] as unknown[],
  membersDeferred: null as ReturnType<typeof createDeferred<unknown[]>> | null,
  loadRowsDeferred: null as ReturnType<
    typeof createDeferred<Array<{ personId: string; startsAt: Date }>>
  > | null,
  availabilityDeferred: null as ReturnType<
    typeof createDeferred<unknown[]>
  > | null,
  reset() {
    this.listUpcomingCalls = [];
    this.membersCalls = 0;
    this.loadRowsCalls = 0;
    this.availabilityCalls = [];
    this.upcomingEvents = [];
    this.members = [];
    this.loadRows = [];
    this.availabilityEntries = [];
    this.membersDeferred = null;
    this.loadRowsDeferred = null;
    this.availabilityDeferred = null;
  },
};

mock.module("@/lib/events", () => ({
  listUpcomingEvents: async (organizationId: string, limit?: number) => {
    state.listUpcomingCalls.push({ organizationId, limit });
    return state.upcomingEvents;
  },
}));

mock.module("@/lib/api-v1-server", () => ({
  apiV1Server: async (path: string) => {
    state.availabilityCalls.push(path);
    if (state.availabilityDeferred) {
      return state.availabilityDeferred.promise;
    }
    return state.availabilityEntries;
  },
}));

mock.module("@/db", () => ({
  db: {
    query: {
      departmentMember: {
        findMany: async () => {
          state.membersCalls += 1;
          if (state.membersDeferred) {
            return state.membersDeferred.promise;
          }
          return state.members;
        },
      },
    },
    select: () => ({
      from: () => ({
        innerJoin: () => ({
          innerJoin: () => ({
            where: () => {
              state.loadRowsCalls += 1;
              if (state.loadRowsDeferred) {
                return state.loadRowsDeferred.promise;
              }
              return Promise.resolve(state.loadRows);
            },
          }),
        }),
      }),
    }),
  },
}));

const { getLeaderCoverage } = await import(
  "@/features/home/services/leader-coverage"
);
const { formatDateToYYYYMMDD } = await import("@/lib/availability");

const serviceStartsAt = new Date("2026-12-06T22:00:00.000Z");
const serviceEndsAt = new Date("2026-12-06T23:30:00.000Z");

function makeEvent(): LeaderEvent {
  return {
    id: "event-1",
    kind: "service",
    title: "Culto de domingo",
    startsAt: serviceStartsAt,
    endsAt: serviceEndsAt,
    departments: [
      {
        departmentId: "dept-1",
        department: {
          name: "Louvor",
          functions: [
            { id: "fn-1", name: "Voz" },
            { id: "fn-2", name: "Violão" },
          ],
        },
      },
    ],
    functions: [
      { departmentId: "dept-1", functionId: "fn-1" },
      { departmentId: "dept-1", functionId: "fn-2" },
    ],
    schedule: {
      assignments: [
        {
          personId: "person-1",
          departmentId: "dept-1",
          functionId: "fn-1",
        },
      ],
    },
  };
}

function makeMembers() {
  return [
    {
      departmentId: "dept-1",
      department: { name: "Louvor" },
      person: {
        id: "person-1",
        name: "Ana",
        image: null,
        userId: "user-1",
        organizationId: "org-1",
        user: { image: "https://img/ana.png" },
      },
      assignments: [
        { experienceLevel: "advanced", function: { id: "fn-1" } },
      ],
    },
    {
      departmentId: "dept-1",
      department: { name: "Louvor" },
      person: {
        id: "person-outra-igreja",
        name: "Outro",
        image: null,
        userId: "user-2",
        organizationId: "org-2",
        user: null,
      },
      assignments: [],
    },
  ];
}

describe("getLeaderCoverage", () => {
  beforeEach(() => {
    state.reset();
  });

  it("dispara em paralelo a carga mensal, os membros e a disponibilidade", async () => {
    const event = makeEvent();
    const membersDeferred = createDeferred<unknown[]>();
    const loadRowsDeferred = createDeferred<
      Array<{ personId: string; startsAt: Date }>
    >();
    const availabilityDeferred = createDeferred<unknown[]>();

    state.membersDeferred = membersDeferred;
    state.loadRowsDeferred = loadRowsDeferred;
    state.availabilityDeferred = availabilityDeferred;

    const pending = getLeaderCoverage(
      "org-1",
      { isAdmin: false, ledDepartmentIds: ["dept-1"] },
      { upcomingEvents: [event] as never },
    );

    // As três leituras independentes já começaram antes de qualquer uma
    // resolver; se alguma esperasse a outra, este teste ficaria preso.
    expect(state.loadRowsCalls).toBe(1);
    expect(state.membersCalls).toBe(1);
    expect(state.availabilityCalls).toHaveLength(1);
    expect(state.availabilityCalls[0]).toContain("/availability/team?from=");
    expect(state.listUpcomingCalls).toHaveLength(0);

    membersDeferred.resolve(makeMembers());
    loadRowsDeferred.resolve([
      { personId: "person-1", startsAt: serviceStartsAt },
      { personId: "person-1", startsAt: serviceStartsAt },
    ]);
    availabilityDeferred.resolve([
      {
        personId: "person-1",
        personName: "Ana",
        date: formatDateToYYYYMMDD(serviceStartsAt),
        isBlocked: true,
        reason: null,
        allDay: true,
        periods: [],
      },
    ]);

    const result = await pending;

    expect(result.services).toHaveLength(1);
    expect(result.services[0]).toMatchObject({
      eventId: "event-1",
      total: 2,
      filled: 1,
      open: 1,
      assignedPersonIds: ["person-1"],
      unavailablePersonIds: ["person-1"],
      openSlots: [
        {
          departmentId: "dept-1",
          departmentName: "Louvor",
          functionId: "fn-2",
          functionName: "Violão",
        },
      ],
    });
    expect(result.volunteers).toEqual([
      {
        personId: "person-1",
        name: "Ana",
        avatarUrl: "https://img/ana.png",
        departmentId: "dept-1",
        departmentName: "Louvor",
        functionIds: ["fn-1"],
        experienceLevel: "advanced",
        monthAssignments: 2,
      },
    ]);
  });

  it("usa a agenda recebida para evitar uma segunda leitura de eventos", async () => {
    state.members = makeMembers();
    state.loadRows = [];
    state.availabilityEntries = [];

    await getLeaderCoverage(
      "org-1",
      { isAdmin: true, ledDepartmentIds: [] },
      { upcomingEvents: [makeEvent()] as never },
    );

    expect(state.listUpcomingCalls).toHaveLength(0);
    expect(state.availabilityCalls).toHaveLength(1);
  });

  it("quando não recebe a agenda, busca os próximos 12 eventos", async () => {
    state.upcomingEvents = [makeEvent()];
    state.members = makeMembers();
    state.loadRows = [];
    state.availabilityEntries = [];

    const result = await getLeaderCoverage("org-1", {
      isAdmin: true,
      ledDepartmentIds: [],
    });

    expect(state.listUpcomingCalls).toEqual([
      { organizationId: "org-1", limit: 12 },
    ]);
    expect(result.services).toHaveLength(1);
    expect(result.volunteers).toHaveLength(1);
  });

  it("inicia a carga mensal antes da agenda em promessa resolver", async () => {
    const eventsDeferred = createDeferred<LeaderEvent[]>();
    state.members = makeMembers();
    state.availabilityEntries = [];

    const pending = getLeaderCoverage(
      "org-1",
      { isAdmin: true, ledDepartmentIds: [] },
      { upcomingEvents: eventsDeferred.promise as never },
    );

    expect(state.loadRowsCalls).toBe(1);
    expect(state.membersCalls).toBe(0);
    expect(state.availabilityCalls).toHaveLength(0);

    eventsDeferred.resolve([makeEvent()]);

    const result = await pending;

    expect(state.membersCalls).toBe(1);
    expect(state.availabilityCalls).toHaveLength(1);
    expect(result.services).toHaveLength(1);
    expect(result.volunteers).toHaveLength(1);
  });

  it("não consulta membros nem carga mensal quando a agenda não tem departamentos", async () => {
    const eventWithoutDepartments: LeaderEvent = {
      ...makeEvent(),
      departments: [],
      functions: [],
      schedule: { assignments: [] },
    };

    const result = await getLeaderCoverage(
      "org-1",
      { isAdmin: true, ledDepartmentIds: [] },
      { upcomingEvents: [eventWithoutDepartments] as never },
    );

    expect(state.loadRowsCalls).toBe(0);
    expect(state.membersCalls).toBe(0);
    expect(result.volunteers).toEqual([]);
    expect(result.services[0]).toMatchObject({
      total: 0,
      filled: 0,
      open: 0,
      openSlots: [],
    });
  });

  it("ignora eventos fora dos departamentos liderados sem buscar cobertura", async () => {
    const result = await getLeaderCoverage(
      "org-1",
      { isAdmin: false, ledDepartmentIds: [] },
      { upcomingEvents: [makeEvent()] as never },
    );

    expect(state.loadRowsCalls).toBe(0);
    expect(state.membersCalls).toBe(0);
    expect(state.availabilityCalls).toHaveLength(0);
    expect(result).toEqual({ services: [], volunteers: [] });
  });
});
