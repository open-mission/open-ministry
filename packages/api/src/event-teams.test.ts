import { describe, expect, it } from "bun:test";
import { createActorContext, createAppDeps } from "@openministry/core";
import { createApiApp } from "./app";
import { scopeForRequest } from "./middleware/scope";
import type { ResolvedIdentity } from "./types";

const eventInput = {
  title: "Culto",
  kind: "service" as const,
  startsAt: new Date("2026-12-13T09:00:00.000Z"),
  endsAt: new Date("2026-12-13T11:00:00.000Z"),
  recurrence: "none" as const,
  recurrenceInterval: 1,
  departmentIds: [],
};

describe("GET /events/{id}/teams", () => {
  it("returns the compact response with private no-store caching and documents the path", async () => {
    let identity: ResolvedIdentity | null = null;
    const deps = createAppDeps();
    await deps.permissions.setModuleEnabled("org-1", "agenda", true);
    const event = await deps.events.create("org-1", eventInput);
    const app = createApiApp(deps, { resolver: { async resolve() { return identity; } } });
    identity = {
      actor: createActorContext({
        userId: "admin-1", email: "admin@example.org", organizationId: "org-1", role: "admin",
        requestId: "request-1", authType: "session",
      }),
      platformRole: "user",
      platformStatements: [],
    };

    const response = await app.request(`/events/${event.id}/teams`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({
      data: { departments: [], assignments: [], unavailablePeopleMap: {}, currentUserId: "admin-1", isAdmin: true },
    });

    const spec = await app.request("/openapi.json");
    const document = await spec.json() as { paths: Record<string, unknown> };
    expect(document.paths["/events/{id}/teams"]).toBeDefined();
  });

  it("denies an actor without agenda.read and hides events from other tenants", async () => {
    let identity: ResolvedIdentity | null = null;
    const deps = createAppDeps();
    await deps.permissions.setModuleEnabled("org-1", "agenda", true);
    const event = await deps.events.create("org-1", eventInput);
    const otherTenantEvent = await deps.events.create("org-2", eventInput);
    const app = createApiApp(deps, { resolver: { async resolve() { return identity; } } });
    identity = {
      actor: createActorContext({
        userId: "member-1", email: "member@example.org", organizationId: "org-1", role: "member",
        requestId: "request-2", authType: "session",
      }),
      platformRole: "user",
      platformStatements: [],
    };

    expect((await app.request(`/events/${event.id}/teams`)).status).toBe(404);
    identity = {
      ...identity,
      actor: createActorContext({
        userId: "admin-1", email: "admin@example.org", organizationId: "org-1", role: "admin",
        requestId: "request-3", authType: "session",
      }),
    };
    expect((await app.request(`/events/${otherTenantEvent.id}/teams`)).status).toBe(404);
  });

  it("uses the events read scope", () => {
    expect(scopeForRequest("GET", "/api/v1/events/event-1/teams")).toBe("events:read");
  });
});
