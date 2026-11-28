import { describe, expect, it } from "bun:test";
import { createActorContext, createAppDeps, FixedClock, type AppDeps } from "@openministry/core";
import { createApiApp } from "./app";
import { scopeForRequest } from "./middleware/scope";
import type { ResolvedIdentity } from "./types";

const actor = createActorContext({
  userId: "u1",
  email: "user@church.test",
  organizationId: "org-1",
  personId: "person-1",
  role: "admin",
  requestId: "r1",
  authType: "session",
});

function setup() {
  let identity: ResolvedIdentity | null = null;
  const deps: AppDeps = createAppDeps({ clock: new FixedClock(new Date()) });
  const app = createApiApp(deps, { resolver: { async resolve() { return identity; } } });
  return {
    app,
    deps,
    set(next: ResolvedIdentity | null) { identity = next; },
  };
}

const as = (a = actor): ResolvedIdentity => ({ actor: a, platformRole: "user", platformStatements: [] });

describe("Wave 5 scopes", () => {
  it("maps every new domain explicitly and fails closed", () => {
    expect(scopeForRequest("GET", "/tasks")).toBe("tasks:read");
    expect(scopeForRequest("POST", "/announcements")).toBe("communication:write");
    expect(scopeForRequest("GET", "/notifications/unread-count")).toBe("communication:read");
    expect(scopeForRequest("GET", "/bible/verse-of-the-day")).toBe("bible:read");
    expect(scopeForRequest("GET", "/jobs")).toBe("jobs:read");
    expect(scopeForRequest("DELETE", "/media/id")).toBe("media:write");
    expect(scopeForRequest("GET", "/desconhecido")).toBeNull();
  });
});

describe("Wave 5 HTTP contracts", () => {
  it("serves inbox, verse, jobs and media with the standard envelope", async () => {
    const { app, deps, set } = setup();
    await deps.permissions.setModuleEnabled("org-1", "announcements", true);
    await deps.permissions.setModuleEnabled("org-1", "tasks", true);
    set(as());
    const inbox = await app.request("/notifications");
    expect(inbox.status).toBe(200);
    expect(Array.isArray(((await inbox.json()) as any).data)).toBe(true);
    expect((await app.request("/bible/verse-of-the-day")).status).toBe(200);
    expect((await app.request("/jobs")).status).toBe(200);
    expect((await app.request("/media")).status).toBe(200);
    expect((await app.request("/tasks")).status).toBe(200);
  });

  it("blocks non-admin task readers from private tasks", async () => {
    const { app, deps, set } = setup();
    await deps.permissions.setModuleEnabled("org-1", "tasks", true);
    await deps.tasks.create("org-1", {
      title: "Privada",
      visibility: "personal",
      status: "todo",
      delegationType: "shared",
      createdById: "u1",
    });
    set(as(createActorContext({ ...actor, userId: "u2", role: "member" })));
    const response = await app.request("/tasks");
    expect(response.status).toBe(200);
    expect(((await response.json()) as any).data).toEqual([]);
  });

  it("prefixes spec paths exactly once when mounted under /api/v1", async () => {
    const app = createApiApp(createAppDeps(), {
      resolver: { async resolve() { return null; } },
      basePath: "/api/v1",
    });
    const spec = (await (await app.request("/api/v1/openapi.json")).json()) as any;
    const paths = Object.keys(spec.paths);
    expect(paths.every((path) => path.startsWith("/api/v1/"))).toBe(true);
    expect(paths.some((path) => path.includes("/api/v1/api/v1"))).toBe(false);
    // Paths already carry /api/v1; the server URL is the origin only (no doubling).
    expect(spec.servers[0].url).toBe("http://localhost");
  });

  it("documents all wave 5 paths in OpenAPI 3.1", async () => {
    const { app } = setup();
    const spec = (await (await app.request("/openapi.json")).json()) as any;
    for (const path of [
      "/notifications",
      "/announcements",
      "/tasks",
      "/bible/verse-of-the-day",
      "/jobs",
      "/media",
    ]) {
      expect(Object.keys(spec.paths)).toContain(path);
    }
  });
});
