import { describe, expect, it } from "bun:test";
import {
  createActorContext,
  createAppDeps,
  FixedClock,
  scopesForChurchRole,
  type AppDeps,
} from "@openministry/core";
import { createApiApp } from "./app";
import type { ResolvedIdentity } from "./types";

const now = new Date("2026-06-15T12:00:00.000Z");

const member = createActorContext({
  userId: "member-1",
  email: "member@church.test",
  emailVerified: true,
  organizationId: "org-1",
  personId: "person-member",
  role: "member",
  requestId: "r1",
  authType: "session",
  sessionId: "session-member",
  scopes: scopesForChurchRole("member"),
});

function setup() {
  let identity: ResolvedIdentity | null = null;
  const deps: AppDeps = createAppDeps(
    { clock: new FixedClock(now) },
    {
      memberships: [
        {
          organizationId: "org-1",
          organizationName: "Igreja",
          userId: "member-1",
          role: "member",
          joinedAt: new Date("2025-03-02T00:00:00.000Z"),
        },
      ],
    },
  );
  const app = createApiApp(deps, {
    resolver: {
      async resolve() {
        return identity;
      },
    },
  });
  return {
    app,
    deps,
    as(actor: typeof member) {
      identity = { actor, platformRole: "user", platformStatements: [] };
    },
  };
}

async function body(response: Response) {
  return (await response.json()) as any;
}

describe("#55 home overview contract", () => {
  it("returns empty blocks when there is no upcoming service", async () => {
    const { app, as } = setup();
    as(member);
    const response = await body(await app.request("/home/overview"));
    expect(response.data.nextService).toBeNull();
    expect(response.data.team).toEqual([]);
    expect(response.data.songs).toEqual([]);
    expect(response.data.membership.joinedAt).toBe("2025-03-02T00:00:00.000Z");
  });

  it("returns the next service team, set list keys and tenure", async () => {
    const { app, deps, as } = setup();
    const department = await deps.departments.create("org-1", { name: "Louvor" });
    const person = await deps.people.create("org-1", { name: "Ana" });
    const song = await deps.songs.create("org-1", {
      title: "Cantai",
      tone: "G",
      capo: 0,
      tags: [],
      chords: "[Verso]\nG C D",
    });
    const event = await deps.events.create("org-1", {
      title: "Culto de domingo",
      kind: "service",
      startsAt: new Date("2026-06-21T22:00:00.000Z"),
      endsAt: new Date("2026-06-22T00:00:00.000Z"),
      recurrence: "none",
      recurrenceInterval: 1,
      departmentIds: [department.id],
    });
    await deps.schedules.assign("org-1", {
      eventId: event.id,
      departmentId: department.id,
      functionId: "fn-1",
      personId: person.id,
    });
    await deps.plans.createItem("org-1", event.id, {
      type: "item",
      title: "Cantai",
      durationSeconds: 240,
      songId: song.id,
    });

    // O culto pede duas funções; só uma está preenchida.
    const appWithRequirements = createApiApp(
      {
        ...deps,
        events: {
          ...deps.events,
          async listFunctionRequirements() {
            return [
              { departmentId: department.id, functionId: "fn-1" },
              { departmentId: department.id, functionId: "fn-2" },
            ];
          },
        },
      },
      {
        resolver: {
          async resolve() {
            return { actor: member, platformRole: "user", platformStatements: [] };
          },
        },
      },
    );

    const response = await body(await appWithRequirements.request("/home/overview"));

    expect(response.data.nextService).toMatchObject({
      eventId: event.id,
      title: "Culto de domingo",
      startsAt: "2026-06-21T22:00:00.000Z",
      functionsTotal: 2,
      functionsFilled: 1,
      openSlots: 1,
    });
    expect(response.data.team).toEqual([
      { personId: person.id, name: "Ana", role: "Equipe", avatarUrl: null },
    ]);
    expect(response.data.songs).toEqual([
      { songId: song.id, title: "Cantai", key: "G" },
    ]);
    expect(response.data.membership.joinedAt).toBe("2025-03-02T00:00:00.000Z");
  });

  it("requires events:read", async () => {
    const { app, as } = setup();
    as(createActorContext({ ...member, scopes: [], requestId: "r9" }));
    expect((await app.request("/home/overview")).status).toBe(403);
  });
});