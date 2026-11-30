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
  email: "member@church.test",
  personId: "person-member",
  role: "member",
  sessionId: "session-member",
  scopes: scopesForChurchRole("member"),
});
const impersonated = createActorContext({
  ...admin,
  impersonatorId: "super-admin",
});

function setup() {
  let identity: ResolvedIdentity | null = null;
  const deps: AppDeps = createAppDeps({ clock: new FixedClock(now) });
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

describe("Settings v1 contracts", () => {
  it("reads and updates personal notification preferences", async () => {
    const { app, as } = setup();
    as(member);

    const initial = await app.request("/settings/notifications");
    expect(initial.status).toBe(200);
    const initialBody = await body(initial);
    expect(initialBody.data).toEqual({
      email: true,
      whatsapp: true,
      push: { isSubscribed: false, subscriptions: 0, publicKey: "", configured: false },
    });

    const patched = await app.request("/settings/notifications", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: false }),
    });
    expect(patched.status).toBe(200);
    const patchedBody = await body(patched);
    expect(patchedBody.data.email).toBe(false);
    expect(patchedBody.data.whatsapp).toBe(true);

    const empty = await app.request("/settings/notifications", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(empty.status).toBe(400);
  });

  it("creates, lists and revokes a calendar feed with tenant scoping", async () => {
    const { app, as } = setup();
    as(member);

    const created = await app.request("/settings/calendar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ label: "Minha agenda" }),
    });
    expect(created.status).toBe(201);
    const createdBody = await body(created);
    const feedId = createdBody.data.feed.id as string;
    expect(createdBody.data.token.length).toBeGreaterThan(20);
    expect(createdBody.data.url).toContain(createdBody.data.token);

    const list = await body(await app.request("/settings/calendar"));
    expect(list.data.preferences).toEqual({ weekStartsOn: 0, timezone: "America/Sao_Paulo" });
    expect(list.data.feeds).toHaveLength(1);

    const revoked = await app.request(`/settings/calendar?feedId=${feedId}`, { method: "DELETE" });
    expect(revoked.status).toBe(204);

    const empty = await body(await app.request("/settings/calendar"));
    expect(empty.data.feeds).toHaveLength(0);

    const again = await app.request(`/settings/calendar?feedId=${feedId}`, { method: "DELETE" });
    expect(again.status).toBe(404);
  });

  it("does not leak a feed across organizations", async () => {
    const { app, as } = setup();
    as(member);
    const created = await body(
      await app.request("/settings/calendar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      }),
    );

    as(
      createActorContext({
        ...member,
        organizationId: "org-2",
        requestId: "r2",
      }),
    );
    const list = await body(await app.request("/settings/calendar"));
    expect(list.data.feeds).toHaveLength(0);

    const attempt = await app.request(`/settings/calendar?feedId=${created.data.feed.id}`, {
      method: "DELETE",
    });
    expect(attempt.status).toBe(404);
  });

  it("lists sessions and refuses to revoke the current one", async () => {
    const { app, as } = setup();
    as(member);

    const list = await body(await app.request("/settings/sessions"));
    expect(list.data).toHaveLength(1);
    expect(list.data[0]).toMatchObject({ id: "session-member", isCurrent: true });

    const current = await app.request("/settings/sessions/session-member", { method: "DELETE" });
    expect(current.status).toBe(403);

    const missing = await app.request("/settings/sessions/unknown", { method: "DELETE" });
    expect(missing.status).toBe(404);
  });

  it("lists passkeys and returns 404 when deleting an unknown one", async () => {
    const { app, as } = setup();
    as(member);
    expect((await body(await app.request("/settings/passkeys"))).data).toEqual([]);
    const response = await app.request("/settings/passkeys?passkeyId=nope", { method: "DELETE" });
    expect(response.status).toBe(404);
  });

  it("keeps admin-only settings behind the church admin role", async () => {
    const { app, as } = setup();
    as(member);
    expect((await app.request("/settings/whatsapp")).status).toBe(403);
    expect((await app.request("/settings/permissions")).status).toBe(403);

    as(admin);
    const whatsapp = await body(await app.request("/settings/whatsapp"));
    expect(whatsapp.data).toMatchObject({ state: "ready", providerConfigured: false });
    expect(JSON.stringify(whatsapp)).not.toMatch(/token|secret|apiKey/i);

    const permissions = await body(await app.request("/settings/permissions"));
    expect(permissions.data).toHaveProperty("modules");
    expect(permissions.data).toHaveProperty("policy");
  });

  it("blocks writes while impersonating", async () => {
    const { app, as } = setup();
    as(impersonated as unknown as typeof admin);
    const response = await app.request("/settings/notifications", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: true }),
    });
    expect(response.status).toBe(403);
  });

  it("requires the me:read scope", async () => {
    const { app, as } = setup();
    as(
      createActorContext({
        ...member,
        userId: "no-scope",
        scopes: [],
        requestId: "r9",
      }),
    );
    expect((await app.request("/settings/notifications")).status).toBe(403);
  });

  it("publishes the settings routes in the OpenAPI document", async () => {
    const { app } = setup();
    const spec = (await (await app.request("/openapi.json")).json()) as any;
    for (const path of [
      "/settings/notifications",
      "/settings/calendar",
      "/settings/sessions",
      "/settings/sessions/{id}",
      "/settings/passkeys",
      "/settings/whatsapp",
      "/settings/permissions",
    ]) {
      expect(Object.keys(spec.paths), path).toContain(path);
    }
    expect(spec.paths["/settings/notifications"].get.security).toBeDefined();
    expect(spec.paths["/settings/whatsapp"].get.description).toBeUndefined();
    expect(spec.paths["/settings/whatsapp"].get.summary).toContain("admin only");
  });
});
