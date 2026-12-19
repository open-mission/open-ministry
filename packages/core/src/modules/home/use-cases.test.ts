import { describe, expect, it } from "bun:test";

import { createActorContext } from "../../shared/actor";
import { getHomeOverview, type HomeDeps } from "./use-cases";

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("getHomeOverview", () => {
  it("parallelizes independent rounds and deduplicates department function lookups", async () => {
    const actor = createActorContext({
      authType: "session",
      userId: "user-1",
      email: "admin@igreja.test",
      requestId: "req-1",
      organizationId: "org-1",
      role: "admin",
      scopes: ["events:read"],
    });

    const joinedAtDeferred = createDeferred<Date | null>();
    const eventsDeferred = createDeferred<{
      items: Array<{
        id: string;
        kind: "service";
        title: string;
        startsAt: Date;
        departmentIds: string[];
      }>;
      total: number;
    }>();

    const assignmentsDeferred = createDeferred<
      Array<{ personId: string; departmentId: string; functionId: string }>
    >();
    const planItemsDeferred = createDeferred<
      Array<{ type: "item"; songId: string | null }>
    >();
    const requirementsDeferred = createDeferred<
      Array<{ departmentId: string; functionId: string }>
    >();

    const listFunctionsCalls: string[] = [];
    const personCalls: string[] = [];
    const songCalls: string[] = [];

    const deps = {
      clock: { now: () => new Date("2026-12-20T12:00:00.000Z") },
      auth: {
        getMembershipJoinedAt: () => joinedAtDeferred.promise,
      },
      events: {
        list: () => eventsDeferred.promise,
        listFunctionRequirements: () => requirementsDeferred.promise,
      },
      schedules: {
        listAssignments: () => assignmentsDeferred.promise,
      },
      plans: {
        listItems: () => planItemsDeferred.promise,
      },
      departments: {
        listFunctions: async (_orgId: string, departmentId: string) => {
          listFunctionsCalls.push(departmentId);
          return [
            { id: `fn-${departmentId}-1`, name: `Função ${departmentId} 1` },
            { id: `fn-${departmentId}-2`, name: `Função ${departmentId} 2` },
          ];
        },
      },
      people: {
        findById: async (_orgId: string, personId: string) => {
          personCalls.push(personId);
          return { id: personId, name: `Pessoa ${personId}` };
        },
      },
      songs: {
        findById: async (_orgId: string, songId: string) => {
          songCalls.push(songId);
          return { id: songId, title: `Canção ${songId}`, tone: "G" };
        },
      },
    } as unknown as HomeDeps;

    const overviewPromise = getHomeOverview(deps, actor);

    // Round 1: joinedAt and events.list are launched together
    eventsDeferred.resolve({
      items: [
        {
          id: "evt-1",
          kind: "service",
          title: "Culto de Domingo",
          startsAt: new Date("2026-12-21T19:00:00.000Z"),
          departmentIds: ["dept-1", "dept-2"],
        },
      ],
      total: 1,
    });
    joinedAtDeferred.resolve(new Date("2025-01-10T00:00:00.000Z"));

    await Promise.resolve();
    await Promise.resolve();

    // Round 2: assignments, planItems, and function requirements resolve together
    assignmentsDeferred.resolve([
      { personId: "p-1", departmentId: "dept-1", functionId: "fn-dept-1-1" },
    ]);
    planItemsDeferred.resolve([
      { type: "item", songId: "song-1" },
      { type: "item", songId: "song-1" },
    ]);
    requirementsDeferred.resolve([]);

    const result = await overviewPromise;

    // dept-1 appears in both assignments and nextService.departmentIds,
    // so it must only be queried once.
    expect(listFunctionsCalls).toEqual(["dept-1", "dept-2"]);
    expect(personCalls).toEqual(["p-1"]);
    expect(songCalls).toEqual(["song-1"]);
    expect(result.nextService).toEqual({
      eventId: "evt-1",
      title: "Culto de Domingo",
      startsAt: "2026-12-21T19:00:00.000Z",
      functionsTotal: 4,
      functionsFilled: 1,
      openSlots: 3,
    });
    expect(result.team).toEqual([
      { personId: "p-1", name: "Pessoa p-1", role: "Função dept-1 1", avatarUrl: null },
    ]);
    expect(result.songs).toEqual([{ songId: "song-1", title: "Canção song-1", key: "G" }]);
    expect(result.membership).toEqual({ joinedAt: "2025-01-10T00:00:00.000Z" });
  });
});
