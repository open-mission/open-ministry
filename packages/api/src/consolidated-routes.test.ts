import { describe, expect, it } from "bun:test";
import {
  createActorContext,
  createAppDeps,
  FixedClock,
  type AppDeps,
} from "@openministry/core";
import { createApiApp } from "./app";
import { extractClientIp } from "./http/client-ip";
import { scopeForRequest } from "./middleware/scope";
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

const leader = createActorContext({
  userId: "leader-1",
  email: "leader@church.test",
  organizationId: "org-1",
  role: "member",
  departmentIds: ["dept-1"],
  ledDepartmentIds: ["dept-1"],
  requestId: "r2",
  authType: "session",
});

const member = createActorContext({
  userId: "member-1",
  email: "member@church.test",
  organizationId: "org-1",
  role: "member",
  departmentIds: ["dept-1"],
  ledDepartmentIds: [],
  requestId: "r3",
  authType: "session",
});

function setup(overrides: Partial<AppDeps> = {}) {
  let identity: ResolvedIdentity | null = null;
  const deps: AppDeps = createAppDeps({
    clock: new FixedClock(now),
    ...overrides,
  });
  const app = createApiApp(deps, {
    resolver: { async resolve() { return identity; } },
  });
  return {
    app,
    deps,
    set(actor: typeof admin) {
      identity = { actor, platformRole: "user", platformStatements: [] };
    },
    setIdentity(next: ResolvedIdentity | null) {
      identity = next;
    },
  };
}

describe("Consolidated v1 route scopes", () => {
  it("maps offline-data and department rehearsal alerts explicitly", () => {
    expect(scopeForRequest("GET", "/offline-data")).toBe("me:read");
    expect(scopeForRequest("GET", "/departments/dept-1/rehearsals/alerts")).toBe("rehearsals:read");
    expect(scopeForRequest("PUT", "/departments/dept-1/rehearsals/alerts")).toBe("rehearsals:write");
    expect(scopeForRequest("POST", "/departments/dept-1/rehearsals/alerts")).toBe("rehearsals:write");
    expect(scopeForRequest("GET", "/communication/whatsapp/logs")).toBe("communication:read");
    expect(scopeForRequest("GET", "/plans/event-1/pdf")).toBe("plans:read");
    expect(scopeForRequest("GET", "/songs/usage")).toBe("music:read");
    expect(scopeForRequest("GET", "/songs/song-1/usage")).toBe("music:read");
  });
});

describe("Consolidated v1 endpoints", () => {
  it("validates IPv4, IPv6 and IPv4-mapped IPv6 while rejecting malformed headers", () => {
    expect(
      extractClientIp(
        new Headers({
          "x-vercel-forwarded-for": "::ffff:203.0.113.5",
          "x-forwarded-for": "198.51.100.1",
        }),
      ),
    ).toBe("::ffff:203.0.113.5");
    expect(
      extractClientIp(new Headers({ "x-vercel-forwarded-for": ":" })),
    ).toBe("unknown");
    expect(
      extractClientIp(new Headers({ "x-real-ip": "a:b" })),
    ).toBe("unknown");
  });

  it("serves offline-data only to authenticated callers with full domain scopes", async () => {
    const { app, setIdentity } = setup();
    expect((await app.request("/offline-data")).status).toBe(401);

    setIdentity({
      actor: createActorContext({ ...admin, authType: "bearer", scopes: ["music:read"] }),
      platformRole: "user",
      platformStatements: [],
    });
    expect((await app.request("/offline-data")).status).toBe(403);

    setIdentity({
      actor: createActorContext({ ...admin, authType: "bearer", scopes: ["me:read"] }),
      platformRole: "user",
      platformStatements: [],
    });
    expect((await app.request("/offline-data")).status).toBe(403);

    setIdentity({
      actor: createActorContext({
        ...admin,
        authType: "bearer",
        scopes: ["me:read", "events:read", "schedules:read", "plans:read", "people:read"],
      }),
      platformRole: "user",
      platformStatements: [],
    });
    const res = await app.request("/offline-data");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { organizationId: string } };
    expect(body.data.organizationId).toBe("org-1");
  });

  it("enforces admin/leader scoping and fail-closed 403 on /communication/whatsapp/logs", async () => {
    const calls: Array<{ organizationId: string; departmentIds?: readonly string[] }> = [];
    const { app, set } = setup({
      whatsappLogs: {
        async list(organizationId, filter) {
          calls.push({ organizationId, departmentIds: filter.departmentIds });
          return { logs: [], total: 0 };
        },
      },
    });

    set(member);
    expect((await app.request("/communication/whatsapp/logs")).status).toBe(403);
    expect(calls).toHaveLength(0);

    set(leader);
    expect((await app.request("/communication/whatsapp/logs")).status).toBe(200);
    expect(calls[0]).toEqual({ organizationId: "org-1", departmentIds: ["dept-1"] });

    set(admin);
    expect((await app.request("/communication/whatsapp/logs")).status).toBe(200);
    expect(calls[1]).toEqual({ organizationId: "org-1", departmentIds: undefined });
  });

  it("serves rehearsal detail, update and department alert rules with RBAC", async () => {
    const { app, deps, set } = setup();
    await deps.permissions.setModuleEnabled("org-1", "rehearsals", true);
    const dept = await deps.departments.create("org-1", { name: "Louvor" });
    await deps.departments.setModule("org-1", dept.id, "rehearsals", true);

    set(leader);
    const created = await app.request("/rehearsals", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        departmentId: dept.id,
        title: "Ensaio Geral",
        startsAt: "2026-12-12T19:00:00.000Z",
        endsAt: "2026-12-12T20:30:00.000Z",
      }),
    });
    expect(created.status).toBe(201);
    const createdBody = (await created.json()) as { data: { id: string } };

    const detail = await app.request(`/rehearsals/${createdBody.data.id}`);
    expect(detail.status).toBe(200);

    const updated = await app.request(`/rehearsals/${createdBody.data.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Ensaio Atualizado" }),
    });
    expect(updated.status).toBe(200);
    expect(((await updated.json()) as { data: { title: string } }).data.title).toBe("Ensaio Atualizado");

    const alertsGet = await app.request(`/departments/${dept.id}/rehearsals/alerts`);
    expect(alertsGet.status).toBe(200);
    expect(((await alertsGet.json()) as { data: unknown[] }).data).toHaveLength(1);

    // Non-member of dept-1 must not read rehearsals or seed/read alert rules (IDOR prevention).
    const outsider = createActorContext({
      ...member,
      userId: "outsider-1",
      departmentIds: ["dept-other"],
      ledDepartmentIds: [],
    });
    set(outsider);
    expect((await app.request(`/rehearsals?departmentId=${dept.id}`)).status).toBe(403);
    expect((await app.request(`/rehearsals/${createdBody.data.id}`)).status).toBe(403);
    expect((await app.request(`/departments/${dept.id}/rehearsals/alerts`)).status).toBe(403);

    set(member);
    expect((await app.request(`/rehearsals/${createdBody.data.id}`)).status).toBe(200);
    expect((await app.request(`/departments/${dept.id}/rehearsals/alerts`)).status).toBe(200);
    const alertsPutDenied = await app.request(`/departments/${dept.id}/rehearsals/alerts`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ rules: [] }),
    });
    expect(alertsPutDenied.status).toBe(403);

    set(leader);
    const alertsPut = await app.request(`/departments/${dept.id}/rehearsals/alerts`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        rules: [
          {
            label: "2h antes",
            triggerType: "offset_minutes",
            offsetMinutes: 120,
            channels: ["in_app"],
            enabled: true,
          },
        ],
      }),
    });
    expect(alertsPut.status).toBe(200);
    expect(((await alertsPut.json()) as { data: Array<{ label: string }> }).data[0]?.label).toBe("2h antes");

    const alertsReset = await app.request(`/departments/${dept.id}/rehearsals/alerts`, {
      method: "POST",
    });
    expect(alertsReset.status).toBe(200);
  });

  it("marks and lists rehearsal attendance with tenant and department isolation", async () => {
    const { app, deps, set } = setup();
    await deps.permissions.setModuleEnabled("org-1", "rehearsals", true);
    const dept = await deps.departments.create("org-1", { name: "Louvor" });
    await deps.departments.setModule("org-1", dept.id, "rehearsals", true);
    const person = await deps.people.create("org-1", { name: "Ana" });

    set(leader);
    const created = await app.request("/rehearsals", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        departmentId: dept.id,
        title: "Ensaio de quinta",
        startsAt: "2026-12-10T23:00:00.000Z",
        endsAt: "2026-12-11T01:00:00.000Z",
      }),
    });
    expect(created.status).toBe(201);
    const eventId = ((await created.json()) as { data: { id: string } }).data.id;

    const marked = await app.request(`/rehearsals/${eventId}/attendance`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ personId: person.id, status: "present" }),
    });
    expect(marked.status).toBe(201);
    expect(
      ((await marked.json()) as { data: { status: string; personId: string } }).data,
    ).toMatchObject({ status: "present", personId: person.id });

    // Mesma pessoa × ensaio é upsert, não uma segunda linha.
    const remarked = await app.request(`/rehearsals/${eventId}/attendance`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ personId: person.id, status: "absent" }),
    });
    expect(remarked.status).toBe(201);

    set(leader);
    const listed = await app.request(`/rehearsals/${eventId}/attendance`);
    expect(listed.status).toBe(200);
    const rows = ((await listed.json()) as { data: Array<{ status: string }> }).data;
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("absent");

    // Pessoa de outra igreja é barrada pelo adaptador Drizzle (a checagem de
    // organização fica no repositório real, coberto por RLS + filtro explícito).
    // Membro de outro departamento continua sem acesso.
    const outsider = createActorContext({
      ...member,
      userId: "outsider-attendance",
      departmentIds: ["dept-other"],
      ledDepartmentIds: [],
    });
    set(outsider);
    expect((await app.request(`/rehearsals/${eventId}/attendance`)).status).toBe(403);
  });

  it("streams authenticated and public plan PDFs with tenant and token checks", async () => {
    const { app, deps, set } = setup({
      planPdf: {
        async renderForEvent(orgId, eventId) {
          return {
            stream: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
            filename: `${orgId}-${eventId}.pdf`,
          };
        },
        async renderForShareToken(token) {
          if (token !== "valid-share-token-123456") return null;
          return {
            stream: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
            filename: "public-plan.pdf",
          };
        },
      },
    });
    await deps.permissions.setModuleEnabled("org-1", "agenda", true);
    const event = await deps.events.create("org-1", {
      title: "Culto",
      kind: "service",
      startsAt: new Date("2026-12-13T09:00:00.000Z"),
      endsAt: new Date("2026-12-13T11:00:00.000Z"),
      recurrence: "none",
      recurrenceInterval: 1,
      departmentIds: [],
    });

    set(member);
    expect((await app.request(`/plans/${event.id}/pdf`)).status).toBe(403);

    await deps.permissions.setModuleEnabled("org-1", "schedules", true);
    const authPdf = await app.request(`/plans/${event.id}/pdf`);
    expect(authPdf.status).toBe(200);
    expect(authPdf.headers.get("content-type")).toBe("application/pdf");

    await deps.permissions.setModuleEnabled("org-2", "schedules", true);
    set(createActorContext({ ...admin, organizationId: "org-2" }));
    expect((await app.request(`/plans/${event.id}/pdf`)).status).toBe(404);

    const invalidShare = await app.request("/share/plans/short/pdf");
    expect(invalidShare.status).toBe(404);

    const validShare = await app.request("/share/plans/valid-share-token-123456/pdf");
    expect(validShare.status).toBe(200);
    expect(validShare.headers.get("content-type")).toBe("application/pdf");
  });

  it("exposes songs usage endpoints with music:read scope", async () => {
    const { app, deps, set } = setup();
    await deps.permissions.setModuleEnabled("org-1", "music", true);
    const dept = await deps.departments.create("org-1", { name: "Louvor" });
    await deps.departments.setModule("org-1", dept.id, "music", true);
    const song = await deps.songs.create("org-1", {
      title: "Grandes Coisas",
      capo: 0,
      tags: [],
    });

    set(createActorContext({ ...member, departmentIds: [dept.id] }));
    expect((await app.request("/songs/usage")).status).toBe(200);
    expect((await app.request(`/songs/${song.id}/usage`)).status).toBe(200);
  });
});
