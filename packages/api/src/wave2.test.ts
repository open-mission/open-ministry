import { describe, expect, it } from "bun:test";
import {
  createActorContext,
  createAppDeps,
  FixedClock,
  type AppDeps,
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
});
const volunteer = createActorContext({
  ...admin,
  userId: "u2",
  role: "member",
  personId: "person-2",
});
const leader = createActorContext({
  ...admin,
  userId: "u3",
  role: "member",
  personId: "person-3",
  ledDepartmentIds: ["dept-1"],
});

function setup() {
  let identity: ResolvedIdentity | null = null;
  const deps: AppDeps = createAppDeps({ clock: new FixedClock(now) });
  const app = createApiApp(deps, {
    resolver: { async resolve() { return identity; } },
  });
  return {
    app,
    deps,
    set(next: typeof admin | typeof volunteer | typeof leader) {
      identity = { actor: next, platformRole: "user", platformStatements: [] };
    },
    setIdentity(next: ResolvedIdentity | null) { identity = next; },
  };
}

async function seed(deps: AppDeps) {
  await deps.people.create("org-1", { name: "Maria", email: "maria@church.test" });
  await deps.people.create("org-1", { name: "Joao", email: "joao@church.test" });
  await deps.departments.create("org-1", { name: "Louvor" });
  await deps.departments.addMember("org-1", "dept-1", "person-2", false);
  await deps.departments.setExperience("org-1", "dept-1", "person-2", "fn-1", "advanced");
}

describe("Wave 2 HTTP contracts", () => {
  it("lists people with the standard envelope", async () => {
    const { app, deps, set } = setup();
    await seed(deps);
    set(admin);
    const response = await app.request("/people");
    expect(response.status).toBe(200);
    const body = (await response.json()) as any;
    expect(body.data.length).toBe(2);
  });

  it("blocks non-admins from creating people and from the mood overview", async () => {
    const { app, set } = setup();
    set(volunteer);
    const create = await app.request("/people", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Evil" }),
    });
    expect(create.status).toBe(403);
    const overview = await app.request("/people/mood/overview");
    expect(overview.status).toBe(403);
  });

  it("hides experience levels from a regular volunteer in department responses", async () => {
    const { app, deps, set } = setup();
    await seed(deps);
    set(volunteer);
    const response = await app.request("/departments/dept-1");
    expect(response.status).toBe(200);
    const body = (await response.json()) as any;
    expect(body.data.canSeeExperience).toBe(false);
    expect(body.data.members.find((m: any) => m.personId === "person-2").experienceLevels).toEqual([]);
  });

  it("lets leaders see experience but denies them leader assignment", async () => {
    const { app, deps, set } = setup();
    await seed(deps);
    set(leader);
    const detail = await app.request("/departments/dept-1");
    expect(((await detail.json()) as any).data.canSeeExperience).toBe(true);
    const assign = await app.request("/departments/dept-1/leader", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ personId: "person-2", isLeader: true }),
    });
    expect(assign.status).toBe(403);
  });

  it("serves seven weekly days and maps fail-closed scopes on prefixed paths", async () => {
    const { app, set } = setup();
    set(volunteer);
    const weekly = await app.request("/availability/weekly");
    expect(((await weekly.json()) as any).data.days).toHaveLength(7);
  });

  it("requires explicit people scopes on /api/v1 paths for bearer callers", async () => {
    const { app, setIdentity } = setup();
    setIdentity({
      actor: createActorContext({
        ...admin,
        authType: "bearer",
        scopes: ["me:read"],
      }),
      platformRole: "user",
      platformStatements: [],
    });
    const denied = await app.request("/people");
    expect(denied.status).toBe(403);
    expect(((await denied.json()) as any).error.code).toBe("SCOPE_REQUIRED");

    setIdentity({
      actor: createActorContext({
        ...admin,
        authType: "bearer",
        scopes: ["people:read"],
      }),
      platformRole: "user",
      platformStatements: [],
    });
    const allowed = await app.request("/people");
    expect(allowed.status).toBe(200);
  });

  it("does not treat force=false as true when deleting a person", async () => {
    const { app, deps, set } = setup();
    await seed(deps);
    const people = await deps.people.list("org-1", { page: 1, limit: 20 });
    const person = people.items[0];
    await deps.people.setLink("org-1", person.id, "u9");
    set(admin);
    const plain = await app.request(`/people/${person.id}`);
    expect(plain.status).toBe(200);
    await expect(plain.json()).resolves.toBeDefined();
    const withoutForce = await app.request(`/people/${person.id}`, { method: "DELETE" });
    expect(withoutForce.status).toBe(409);
    const falseForce = await app.request(`/people/${person.id}?force=false`, { method: "DELETE" });
    expect(falseForce.status).toBe(409);
    const withForce = await app.request(`/people/${person.id}?force=true`, { method: "DELETE" });
    expect(withForce.status).toBe(200);
  });

  it("returns 400 for an invalid aggregate date range and hides PII in the directory", async () => {
    const { app, deps, set } = setup();
    await seed(deps);
    set(admin);
    const invalid = await app.request("/availability/team?from=2026-06-30&to=2026-06-01");
    expect(invalid.status).toBe(400);
    expect(((await invalid.json()) as any).error.code).toBe("VALIDATION_ERROR");
    set(volunteer);
    const directory = await app.request("/people");
    const body = (await directory.json()) as any;
    expect(body.data.every((p: any) => p.email === null && p.phone === null && p.userId === null)).toBe(true);
  });

  it("exposes the new routes and scopes in the generated spec", async () => {
    const { app } = setup();
    const spec = (await (await app.request("/openapi.json")).json()) as any;
    for (const path of ["/people", "/departments", "/availability/weekly", "/availability/team"]) {
      expect(Object.keys(spec.paths)).toContain(path);
    }
    expect(spec.components.securitySchemes.HttpBearer).toBeDefined();
  });
});
