import { beforeEach, describe, expect, it } from "bun:test";
import { createActorContext, createAppDeps, FixedClock, type AppDeps } from "@openministry/core";
import { createApiApp, type ResolvedIdentity } from "@openministry/api";

const now = new Date("2026-12-10T10:00:00.000Z");

const member = createActorContext({
  userId: "user-1",
  email: "user@church.test",
  organizationId: "org-1",
  role: "member",
  departmentIds: ["dept-1", "dept-2"],
  requestId: "r1",
  authType: "session",
});

function setup() {
  let identity: ResolvedIdentity | null = null;
  const deps: AppDeps = createAppDeps({ clock: new FixedClock(now) });
  const app = createApiApp(deps, {
    resolver: { async resolve() { return identity; } },
    basePath: "/api/v1",
  });
  return {
    app,
    deps,
    setIdentity(next: ResolvedIdentity | null) {
      identity = next;
    },
  };
}

let ctx: ReturnType<typeof setup>;

beforeEach(async () => {
  ctx = setup();
  await ctx.deps.permissions.setModuleEnabled("org-1", "rehearsals", true);
  const d1 = await ctx.deps.departments.create("org-1", { name: "Louvor" });
  const d2 = await ctx.deps.departments.create("org-1", { name: "Mídia" });
  await ctx.deps.departments.setModule("org-1", d1.id, "rehearsals", true);
  await ctx.deps.departments.setModule("org-1", d2.id, "rehearsals", true);
  await ctx.deps.events.create("org-1", {
    title: "Ensaio de Louvor",
    kind: "rehearsal",
    startsAt: new Date("2026-12-12T19:00:00.000Z"),
    endsAt: new Date("2026-12-12T20:30:00.000Z"),
    recurrence: "none",
    recurrenceInterval: 1,
    departmentIds: [d1.id],
  });
  await ctx.deps.events.create("org-1", {
    title: "Ensaio de Mídia",
    kind: "rehearsal",
    startsAt: new Date("2026-12-13T19:00:00.000Z"),
    endsAt: new Date("2026-12-13T20:30:00.000Z"),
    recurrence: "none",
    recurrenceInterval: 1,
    departmentIds: [d2.id],
  });
  ctx.setIdentity({ actor: member, platformRole: "user", platformStatements: [] });
});

describe("GET /api/v1/rehearsals", () => {
  it("responde 401 sem sessão", async () => {
    ctx.setIdentity(null);

    const response = await ctx.app.request("/api/v1/rehearsals");

    expect(response.status).toBe(401);
  });

  it("responde 403 quando módulo de ensaios está desativado", async () => {
    await ctx.deps.permissions.setModuleEnabled("org-1", "rehearsals", false);

    const response = await ctx.app.request("/api/v1/rehearsals");

    expect(response.status).toBe(403);
  });

  it("responde 403 para departamento sem ensaios habilitados", async () => {
    const d3 = await ctx.deps.departments.create("org-1", { name: "Infantil" });
    const response = await ctx.app.request(`/api/v1/rehearsals?departmentId=${d3.id}`);

    expect(response.status).toBe(403);
  });

  it("lista ensaios de todos os departamentos acessíveis quando departmentId não é informado", async () => {
    const response = await ctx.app.request("/api/v1/rehearsals");
    const body = (await response.json()) as { data: Array<{ title: string }> };

    expect(response.status).toBe(200);
    expect(body.data).toHaveLength(2);
  });

  it("filtra por departmentId autorizado", async () => {
    const response = await ctx.app.request("/api/v1/rehearsals?departmentId=dept-2");
    const body = (await response.json()) as { data: Array<{ title: string }> };

    expect(response.status).toBe(200);
    expect(body.data.map((r) => r.title)).toEqual(["Ensaio de Mídia"]);
  });
});
