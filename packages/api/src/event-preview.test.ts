import { describe, expect, it } from "bun:test";
import { createActorContext, createAppDeps } from "@openministry/core";
import { createApiApp } from "./app";
import { scopeForRequest } from "./middleware/scope";
import type { ResolvedIdentity } from "./types";

describe("GET /events/{eventId}/preview", () => {
  it("documents the route and returns the ISO date preview envelope", async () => {
    let identity: ResolvedIdentity | null = null;
    const deps = createAppDeps();
    await deps.permissions.setModuleEnabled("org-1", "agenda", true);
    const event = await deps.events.create("org-1", {
      title: "Culto", kind: "service", startsAt: new Date("2026-12-13T09:00:00.000Z"),
      endsAt: new Date("2026-12-13T11:00:00.000Z"), recurrence: "none", recurrenceInterval: 1, departmentIds: [],
    });
    const app = createApiApp(deps, {
      resolver: { async resolve() { return identity; } },
    });
    identity = {
      actor: createActorContext({
        userId: "admin-1", email: "admin@example.org", organizationId: "org-1", role: "admin",
        requestId: "request-1", authType: "session",
      }),
      platformRole: "user",
      platformStatements: [],
    };

    const response = await app.request(`/events/${event.id}/preview`);
    expect(response.status).toBe(200);
    const payload = await response.json() as { data: { startsAt: string; endsAt: string; coverage: unknown } };
    expect(payload.data.startsAt).toBe("2026-12-13T09:00:00.000Z");
    expect(payload.data.endsAt).toBe("2026-12-13T11:00:00.000Z");
    expect(payload.data.coverage).toEqual({ assigned: 0, total: 0 });

    const spec = await app.request("/openapi.json");
    const document = await spec.json() as { paths: Record<string, unknown> };
    expect(document.paths["/events/{eventId}/preview"]).toBeDefined();
  });

  it("maps the endpoint to events:read scope", () => {
    expect(scopeForRequest("GET", "/api/v1/events/event-1/preview")).toBe("events:read");
  });
});
