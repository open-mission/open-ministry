import { describe, expect, it } from "bun:test";
import {
  createActorContext,
  createAppDeps,
  createInMemoryPlanRepository,
  FixedClock,
  type AppDeps,
} from "@openministry/core";
import { createApiApp } from "./app";
import type { ResolvedIdentity } from "./types";

const now = new Date("2026-12-10T10:00:00.000Z");
const admin = createActorContext({
  userId: "admin-1",
  email: "admin@church.test",
  organizationId: "org-1",
  role: "admin",
  requestId: "r1",
  authType: "session",
});
const member = createActorContext({ ...admin, role: "member" });

function setup(publicPlans?: Record<string, unknown>) {
  let identity: ResolvedIdentity | null = null;
  const deps: AppDeps = createAppDeps({
    clock: new FixedClock(now),
    ...(publicPlans
      ? {
          plans: createInMemoryPlanRepository(new FixedClock(now), {
            publicPlans: publicPlans as never,
          }),
        }
      : {}),
  });
  const app = createApiApp(deps, { resolver: { async resolve() { return identity; } } });
  return {
    app,
    deps,
    set(actor: typeof admin) {
      identity = { actor, platformRole: "user", platformStatements: [] };
    },
    setIdentity(next: ResolvedIdentity | null) { identity = next; },
  };
}

const eventInput = {
  title: "Culto",
  startsAt: "2026-12-13T09:00:00.000Z",
  endsAt: "2026-12-13T11:00:00.000Z",
  recurrence: "none",
  recurrenceInterval: 1,
  departmentIds: [],
};

describe("Wave 3 HTTP contracts", () => {
  it("creates events and exposes the calendar window", async () => {
    const { app, deps, set } = setup();
    await deps.permissions.setModuleEnabled("org-1", "agenda", true);
    set(admin);
    const created = await app.request("/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(eventInput),
    });
    expect(created.status).toBe(201);
    const list = await app.request("/calendar/events?from=2026-12-01&to=2026-12-31");
    expect(((await list.json()) as any).data.length).toBe(1);
  });

  it("blocks members from creating events", async () => {
    const { app, deps, set } = setup();
    await deps.permissions.setModuleEnabled("org-1", "agenda", true);
    set(member);
    const response = await app.request("/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(eventInput),
    });
    expect(response.status).toBe(403);
  });

  it("serves a safe public plan without session or PII", async () => {
    const token = "a".repeat(40);
    const { app } = setup({
      [token]: {
        organizationName: "Igreja",
        event: {
          title: "Culto",
          description: " liturgia ",
          location: "Templo",
          startsAt: new Date("2026-12-13T09:00:00.000Z"),
          endsAt: new Date("2026-12-13T11:00:00.000Z"),
          allowPdf: true,
        },
        items: [
          {
            title: "Abertura",
            description: null,
            type: "header",
            durationSeconds: 0,
            startTime: "09:00",
            responsible: "Maria",
            songTitle: null,
            songKey: null,
          },
        ],
      },
    });
    const response = await app.request(`/share/plans/${token}`);
    expect(response.status).toBe(200);
    const body = JSON.stringify(await response.json());
    expect(body).toContain("Igreja");
    expect(body).not.toContain("personId");
    expect(body).not.toContain("email");
  });

  it("requires explicit plans scopes on bearer calls and maps new paths", async () => {
    const { app, setIdentity } = setup();
    setIdentity({
      actor: createActorContext({ ...admin, authType: "bearer", scopes: ["me:read"] }),
      platformRole: "user",
      platformStatements: [],
    });
    const denied = await app.request("/plans/templates");
    expect(denied.status).toBe(403);
    expect(((await denied.json()) as any).error.code).toBe("SCOPE_REQUIRED");
    const spec = (await (await app.request("/openapi.json")).json()) as any;
    for (const path of ["/events", "/calendar/events", "/schedules", "/plans/templates", "/rehearsals", "/share/plans/{token}"]) {
      expect(Object.keys(spec.paths)).toContain(path);
    }
  });
});
