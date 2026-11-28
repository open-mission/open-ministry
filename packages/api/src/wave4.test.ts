import { describe, expect, it } from "bun:test";
import { createActorContext, createAppDeps, FixedClock, type AppDeps } from "@openministry/core";
import { createApiApp } from "./app";
import type { ResolvedIdentity } from "./types";

const now = new Date("2026-12-10T10:00:00.000Z");
const base = {
  userId: "admin-1",
  email: "admin@church.test",
  organizationId: "org-1",
  role: "admin" as const,
  requestId: "r1",
  authType: "session" as const,
};
const admin = createActorContext(base);
const member = createActorContext({ ...base, role: "member", departmentIds: ["dept-1"] });

function setup() {
  let identity: ResolvedIdentity | null = null;
  const deps: AppDeps = createAppDeps({ clock: new FixedClock(now) });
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

async function seed(deps: AppDeps) {
  await deps.permissions.setModuleEnabled("org-1", "music", true);
  await deps.departments.create("org-1", { name: "Louvor" });
  await deps.departments.setModule("org-1", "dept-1", "music", true);
  return deps.songs.create("org-1", {
    title: "Cantai",
    artist: "Artista",
    tone: "G",
    capo: 0,
    tags: ["louvor"],
    chords: "[Verso]\nG C D",
  });
}

describe("Wave 4 songs contracts", () => {
  it("lists songs and exposes offline/stage payloads", async () => {
    const { app, deps, set } = setup();
    const song = await seed(deps);
    set(admin);
    const list = await app.request("/songs");
    expect(((await list.json()) as any).data.length).toBe(1);
    const offline = await app.request("/songs/offline");
    const offlineBody = (await offline.json()) as any;
    expect(offlineBody.data[0].version).toBeTruthy();
    const stage = await app.request(`/songs/${song.id}/stage`);
    expect(((await stage.json()) as any).data.title).toBe("Cantai");
  });

  it("blocks members from creating songs and transparent for ordinary readers", async () => {
    const { app, deps, set } = setup();
    await seed(deps);
    set(member);
    const create = await app.request("/songs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Hack", tags: [] }),
    });
    expect(create.status).toBe(403);
    const list = await app.request("/songs");
    expect(list.status).toBe(200);
  });

  it("requires explicit music scopes for bearer callers", async () => {
    const { app, deps, setIdentity } = setup();
    await deps.permissions.setModuleEnabled("org-1", "music", true);
    setIdentity({
      actor: createActorContext({ ...admin, authType: "bearer", scopes: ["me:read"] }),
      platformRole: "user",
      platformStatements: [],
    });
    const denied = await app.request("/songs");
    expect(denied.status).toBe(403);
    expect(((await denied.json()) as any).error.code).toBe("SCOPE_REQUIRED");
    setIdentity({
      actor: createActorContext({ ...admin, authType: "bearer", scopes: ["music:read"] }),
      platformRole: "user",
      platformStatements: [],
    });
    expect((await app.request("/songs")).status).toBe(200);
  });

  it("documents all song routes in OpenAPI 3.1", async () => {
    const { app } = setup();
    const spec = (await (await app.request("/openapi.json")).json()) as any;
    for (const path of ["/songs", "/songs/offline", "/songs/{id}/stage", "/songs/{id}/arrangements"]) {
      expect(Object.keys(spec.paths)).toContain(path);
    }
  });
});
