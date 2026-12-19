import { describe, expect, it } from "bun:test";
import {
  createActorContext,
  createAppDeps,
  createInMemoryJobRepository,
  FixedClock,
  scopesForChurchRole,
  type AppDeps,
  type CalendarRepositoryPort,
} from "@openministry/core";
import { createApiApp } from "./app";
import type { ResolvedIdentity } from "./types";

const now = new Date("2026-06-15T12:00:00.000Z");

const admin = createActorContext({
  userId: "admin-1",
  email: "admin@church.test",
  emailVerified: true,
  organizationId: "org-1",
  personId: "person-admin",
  role: "admin",
  requestId: "r1",
  authType: "session",
  sessionId: "session-admin",
  scopes: scopesForChurchRole("admin"),
});
const member = createActorContext({
  ...admin,
  userId: "member-1",
  role: "member",
  personId: "person-member",
  ledDepartmentIds: [],
  scopes: scopesForChurchRole("member"),
});
const leader = createActorContext({
  ...admin,
  userId: "leader-1",
  role: "member",
  personId: "person-leader",
  ledDepartmentIds: ["dept-other"],
  scopes: scopesForChurchRole("member"),
});

const calendarStub: CalendarRepositoryPort = {
  async getBundle() {
    return {
      items: [
        {
          id: "event-1",
          type: "event" as const,
          title: "Culto",
          startsAt: "2026-06-10T18:00:00.000Z",
          endsAt: "2026-06-10T20:00:00.000Z",
          allDay: false,
          color: "primary" as const,
        },
        {
          id: "event-2",
          type: "event" as const,
          title: "Culto de julho",
          startsAt: "2026-07-10T18:00:00.000Z",
          endsAt: "2026-07-10T20:00:00.000Z",
          allDay: false,
          color: "primary" as const,
        },
      ],
      preferences: { weekStartsOn: 0, timezone: "America/Sao_Paulo" },
      canViewTeamAvailability: true,
    };
  },
};

function setup() {
  let identity: ResolvedIdentity | null = null;
  const clock = new FixedClock(now);
  const base = createAppDeps({
    clock,
    calendar: calendarStub,
    jobs: createInMemoryJobRepository(clock, {
      jobs: [
        {
          id: "job-failed",
          organizationId: "org-1",
          type: "export_schedule_pdf",
          status: "failed",
          progress: 40,
          fileUrl: null,
          createdById: "member-1",
          createdAt: now,
          error: "boom",
        },
        {
          id: "job-done",
          organizationId: "org-1",
          type: "export_schedule_pdf",
          status: "completed",
          progress: 100,
          fileUrl: null,
          createdById: "member-1",
          createdAt: now,
        },
      ],
    }),
  });
  const deps: AppDeps = base;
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
    as(actor: typeof admin) {
      identity = { actor, platformRole: "user", platformStatements: [] };
    },
  };
}

async function body(response: Response) {
  return (await response.json()) as any;
}

describe("#58 calendar, grants and job retry contracts", () => {
  it("returns the aggregated calendar and filters by range", async () => {
    const { app, as } = setup();
    as(member);

    const all = await body(await app.request("/calendar"));
    expect(all.data.items).toHaveLength(2);
    expect(all.data.preferences.timezone).toBe("America/Sao_Paulo");

    const june = await body(
      await app.request("/calendar?from=2026-06-01T00:00:00.000Z&to=2026-06-30T23:59:59.000Z"),
    );
    expect(june.data.items.map((item: any) => item.id)).toEqual(["event-1"]);
  });

  it("requires agenda:read for the calendar", async () => {
    const { app, as } = setup();
    as(createActorContext({ ...member, scopes: [], requestId: "r9" }));
    expect((await app.request("/calendar")).status).toBe(403);
  });

  it("forwards range and agenda view to the repository adapter and handles date-only bounds", async () => {
    const receivedRanges: Array<unknown> = [];
    const clock = new FixedClock(now);
    const deps = createAppDeps({
      clock,
      calendar: {
        async getBundle(_actor, range) {
          receivedRanges.push(range);
          return {
            items: [
              {
                id: "event-end-of-day",
                type: "event" as const,
                title: "Vigília",
                startsAt: "2026-06-30T22:00:00.000Z",
                endsAt: "2026-06-30T23:30:00.000Z",
                allDay: false,
                color: "primary" as const,
              },
              {
                id: "event-july",
                type: "event" as const,
                title: "Culto de julho",
                startsAt: "2026-07-01T18:00:00.000Z",
                endsAt: "2026-07-01T20:00:00.000Z",
                allDay: false,
                color: "primary" as const,
              },
            ],
            preferences: { weekStartsOn: 0, timezone: "America/Sao_Paulo" },
            canViewTeamAvailability: false,
          };
        },
      },
    });

    const app = createApiApp(deps, {
      resolver: {
        async resolve() {
          return { actor: member, platformRole: "user", platformStatements: [] };
        },
      },
    });

    const res = await body(
      await app.request("/calendar?from=2026-06-01&to=2026-06-30&view=agenda"),
    );
    expect(receivedRanges[0]).toEqual({
      from: "2026-06-01",
      to: "2026-06-30",
      view: "agenda",
    });
    expect(res.data.items.map((item: any) => item.id)).toEqual([
      "event-end-of-day",
    ]);
  });

  it("scopes department grants to admins and the department leader", async () => {
    const { app, deps, as } = setup();
    const department = await deps.departments.create("org-1", { name: "Louvor" });
    const leaderMember = await deps.departments.listMembers("org-1", department.id);
    expect(leaderMember).toEqual([]);

    as(admin);
    expect((await app.request(`/departments/${department.id}/permissions`)).status).toBe(200);

    as(leader);
    // Líder de outro departamento não vê as concessões deste.
    expect((await app.request(`/departments/${department.id}/permissions`)).status).toBe(403);

    // O líder deste departamento vê.
    as(createActorContext({ ...leader, ledDepartmentIds: [department.id], requestId: "r5" }));
    expect((await app.request(`/departments/${department.id}/permissions`)).status).toBe(200);

    as(member);
    expect((await app.request(`/departments/${department.id}/permissions`)).status).toBe(403);

    as(admin);
    expect((await app.request("/departments/unknown/permissions")).status).toBe(404);
  });

  it("retries only failed jobs and keeps the scoping", async () => {
    const { app, as } = setup();
    as(member);

    const retried = await app.request("/jobs/job-failed/retry", { method: "POST" });
    expect(retried.status).toBe(200);
    expect((await body(retried)).data.status).toBe("pending");

    const done = await app.request("/jobs/job-done/retry", { method: "POST" });
    expect(done.status).toBe(409);

    const missing = await app.request("/jobs/nope/retry", { method: "POST" });
    expect(missing.status).toBe(404);
  });

  it("exposes allDay and periods in team availability", async () => {
    const { app, deps, as } = setup();
    await deps.people.create("org-1", { name: "Maria" });
    const person = (await deps.people.list("org-1", { page: 1, limit: 1 })).items[0]!;
    await deps.availability.saveUnavailability("org-1", person.id, {
      date: "2026-06-20",
      allDay: false,
      periods: ["evening"],
    });

    as(admin);
    const response = await body(
      await app.request("/availability/team?from=2026-06-01&to=2026-06-30"),
    );
    expect(response.data[0]).toMatchObject({ allDay: false, periods: ["evening"] });
  });
});