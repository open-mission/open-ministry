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
const impersonated = createActorContext({ ...admin, impersonatorId: "super-1" });

function setup() {
  let identity: ResolvedIdentity | null = null;
  const deps: AppDeps = createAppDeps(
    { clock: new FixedClock(now) },
    {
      users: [
        {
          id: "admin-1",
          name: "Admin",
          email: "admin@church.test",
          tourCompleted: true,
          phone: null,
          birthday: "1990-05-04",
        },
        {
          id: "user-2",
          name: "Outra Pessoa",
          email: "other@church.test",
          tourCompleted: false,
          phone: null,
          birthday: null,
          username: "taken",
        },
      ],
      organizations: [
        { id: "org-1", name: "Igreja", slug: "igreja", createdAt: now },
      ],
      memberships: [
        {
          organizationId: "org-1",
          organizationName: "Igreja",
          userId: "admin-1",
          role: "admin",
        },
      ],
    },
  );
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

describe("#60 profile, calendar preferences and feed lifecycle", () => {
  it("returns the profile fields in GET /me and updates them", async () => {
    const { app, as } = setup();
    as(admin);

    const me = await body(await app.request("/me"));
    expect(me.data.user).toMatchObject({
      name: "Admin",
      birthday: "1990-05-04",
      username: null,
      image: null,
    });

    const updated = await app.request("/me", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Admin Novo", username: "@Novo.User", phone: "+55 11 99999-0000" }),
    });
    expect(updated.status).toBe(200);
    const updatedBody = await body(updated);
    expect(updatedBody.data).toMatchObject({
      name: "Admin Novo",
      username: "novo.user",
      displayUsername: "novo.user",
    });

    const after = await body(await app.request("/me"));
    expect(after.data.user.name).toBe("Admin Novo");
  });

  it("rejects username collisions, empty patches and impersonation", async () => {
    const { app, as } = setup();
    as(admin);

    const collision = await app.request("/me", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "taken" }),
    });
    expect(collision.status).toBe(409);

    const empty = await app.request("/me", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(empty.status).toBe(400);

    const invalid = await app.request("/me", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ birthday: "04/05/1990" }),
    });
    expect(invalid.status).toBe(400);

    as(impersonated as unknown as typeof admin);
    const blocked = await app.request("/me", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Hacker" }),
    });
    expect(blocked.status).toBe(403);
  });

  it("updates calendar display preferences", async () => {
    const { app, as } = setup();
    as(admin);

    const updated = await app.request("/settings/calendar", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ weekStartsOn: 1, timezone: "America/Recife" }),
    });
    expect(updated.status).toBe(200);
    expect((await body(updated)).data).toEqual({ weekStartsOn: 1, timezone: "America/Recife" });

    const list = await body(await app.request("/settings/calendar"));
    expect(list.data.preferences).toEqual({ weekStartsOn: 1, timezone: "America/Recife" });

    const invalid = await app.request("/settings/calendar", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ weekStartsOn: 9, timezone: "" }),
    });
    expect(invalid.status).toBe(400);
  });

  it("renames a feed and rotates its token once", async () => {
    const { app, as } = setup();
    as(admin);

    const created = await body(
      await app.request("/settings/calendar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ label: "Antigo" }),
      }),
    );
    const feedId = created.data.feed.id as string;
    const oldToken = created.data.token as string;

    const renamed = await body(
      await app.request(`/settings/calendar/${feedId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ label: "Novo" }),
      }),
    );
    expect(renamed.data.feed.label).toBe("Novo");
    expect(renamed.data.token).toBe("");

    const rotated = await body(
      await app.request(`/settings/calendar/${feedId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rotate: true }),
      }),
    );
    expect(rotated.data.token).not.toBe("");
    expect(rotated.data.token).not.toBe(oldToken);

    const missing = await app.request("/settings/calendar/unknown", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ label: "x" }),
    });
    expect(missing.status).toBe(404);
  });

  it("keeps church and module updates admin-only", async () => {
    const { app, as } = setup();
    const memberActor = createActorContext({
      ...admin,
      userId: "member-1",
      role: "member",
      requestId: "r2",
      scopes: scopesForChurchRole("member"),
    });
    as(memberActor);
    const church = await app.request("/settings/church", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Nova Igreja" }),
    });
    expect(church.status).toBe(403);

    as(admin);
    const updated = await app.request("/settings/church", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Nova Igreja" }),
    });
    expect(updated.status).toBe(200);
    expect((await body(updated)).data.name).toBe("Nova Igreja");
  });
  it("applies calendar feed content filters on create and update", async () => {
    const { app, as } = setup();
    as(admin);

    const created = await body(
      await app.request("/settings/calendar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ label: "Sem ensaios", includeRehearsals: false }),
      }),
    );
    const feedId = created.data.feed.id as string;
    expect(created.data.feed.includeRehearsals).toBe(false);
    expect(created.data.feed.includeServices).toBe(true);

    const updated = await body(
      await app.request(`/settings/calendar/${feedId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ includeServices: false, includeAssignments: false }),
      }),
    );
    expect(updated.data.feed.includeServices).toBe(false);
    expect(updated.data.feed.includeAssignments).toBe(false);
    expect(updated.data.feed.includeRehearsals).toBe(false);

    const list = await body(await app.request("/settings/calendar"));
    expect(list.data.feeds[0]).toMatchObject({
      includeServices: false,
      includeRehearsals: false,
      includeAssignments: false,
    });
  });
});