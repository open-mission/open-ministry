import { describe, expect, it } from "bun:test";
import {
  API_SCOPES,
  createActorContext,
  createAppDeps,
  FixedClock,
  PLATFORM_STATEMENTS,
  scopesForChurchRole,
  type AppDeps,
  type PlatformActor,
} from "@openministry/core";
import { createApiApp } from "./app";
import { handleApiError } from "./middleware/error";
import { corsMiddleware } from "./middleware/security";
import { assertRequestScope, scopeForRequest } from "./middleware/scope";
import type { ResolvedIdentity } from "./types";

const now = new Date("2026-01-01T00:00:00.000Z");

const sessionActor = createActorContext({
  userId: "admin-1",
  email: "admin@church.test",
  emailVerified: true,
  organizationId: "org-1",
  role: "admin",
  requestId: "r1",
  authType: "session",
});
const memberActor = createActorContext({ ...sessionActor, userId: "member-1", role: "member" });
const superAdmin: PlatformActor = {
  ...createActorContext({
    ...sessionActor,
    userId: "platform-1",
    email: "super@platform.test",
    organizationId: null,
  }),
  platformRole: "super_admin",
  platformStatements: ["access", "manage-integrations", "manage-plans", "manage-organizations", "manage-operators", "read-audit"],
};
const churchAdminPlatform: PlatformActor = {
  ...sessionActor,
  platformRole: "admin",
  platformStatements: [],
};

function setup(options: { invitations?: any[]; apiOptions?: Record<string, unknown> } = {}) {
  let identity: ResolvedIdentity | null = null;
  const deps: AppDeps = createAppDeps(
    { clock: new FixedClock(now) },
    {
      users: [
        { id: "admin-1", name: "Admin", email: "admin@church.test", tourCompleted: false, phone: null, birthday: null },
        { id: "member-1", name: "Member", email: "member@church.test", tourCompleted: false, phone: null, birthday: null },
      ],
      memberships: [
        { organizationId: "org-1", organizationName: "Igreja", userId: "admin-1", role: "admin" },
      ],
      organizations: [{ id: "org-1", name: "Igreja", slug: "igreja", createdAt: now }],
      invitations: options.invitations,
      platform: {
        organizations: [{ id: "org-1", name: "Igreja", slug: "igreja", planId: "free", memberCount: 1, createdAt: now }],
        users: [
          { userId: "platform-1", email: "super@platform.test", name: "Super", isSuperAdmin: true, isBootstrap: false, organizationIds: [], organizationRole: null },
          { userId: "target-1", email: "target@church.test", name: "Target", isSuperAdmin: false, isBootstrap: false, organizationIds: ["org-1"], organizationRole: "member" },
        ],
      },
    },
  );
  const app = createApiApp(deps, {
    resolver: { async resolve() { return identity; } },
    ...options.apiOptions,
  });
  return {
    app,
    setIdentity(next: ResolvedIdentity | null) { identity = next; },
  };
}

const asIdentity = (actor: typeof sessionActor): ResolvedIdentity => ({
  actor,
  platformRole: "user",
  platformStatements: [],
});

describe("API foundation", () => {
  it("serves a public health envelope without authentication", async () => {
    const { app } = setup();
    const response = await app.request("/health");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: { status: "ok", service: "OpenMinistry API", version: "1.0.0" },
    });
  });

  it("generates an OpenAPI 3.1 document with dual auth schemes", async () => {
    const { app } = setup();
    const response = await app.request("/openapi.json");
    expect(response.status).toBe(200);
    const spec = (await response.json()) as Record<string, any>;
    expect(spec.openapi).toBe("3.1.0");
    expect(Object.keys(spec.paths)).toContain("/me");
    expect(Object.keys(spec.paths)).toContain("/platform/impersonation");
    expect(Object.keys(spec.components.securitySchemes)).toEqual(
      expect.arrayContaining(["SessionCookie", "HttpBearer", "ApiKeyAuth"]),
    );
  });

  it("maps unauthenticated requests to the standard error envelope", async () => {
    const { app } = setup();
    const response = await app.request("/me", { headers: { "x-request-id": "req-abc" } });
    expect(response.status).toBe(401);
    const body = (await response.json()) as any;
    expect(body.error.code).toBe("UNAUTHENTICATED");
    expect(body.error.requestId).toBe("req-abc");
    expect(response.headers.get("X-Request-Id")).toBe("req-abc");
  });

  it("returns the active context for a web session", async () => {
    const { app, setIdentity } = setup();
    setIdentity(asIdentity(sessionActor));
    const response = await app.request("/me");
    expect(response.status).toBe(200);
    const body = (await response.json()) as any;
    expect(body.data.context.organizationId).toBe("org-1");
    expect(body.data.context.role).toBe("admin");
    expect(body.data.authType).toBe("session");
  });

  it("requires explicit scopes from bearer and api-key callers", async () => {
    const { app, setIdentity } = setup();
    setIdentity({
      actor: createActorContext({ ...sessionActor, authType: "bearer", scopes: ["platform:admin"] }),
      platformRole: "user",
      platformStatements: [],
    });
    const response = await app.request("/me");
    expect(response.status).toBe(403);
    expect(((await response.json()) as any).error.code).toBe("SCOPE_REQUIRED");
  });

  it("rejects validation errors with a 400 envelope", async () => {
    const { app, setIdentity } = setup();
    setIdentity(asIdentity(sessionActor));
    const response = await app.request("/invitations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ organizationId: "org-1", email: "not-an-email", role: "member" }),
    });
    expect(response.status).toBe(400);
    expect(((await response.json()) as any).error.code).toBe("VALIDATION_ERROR");
  });
});

describe("identity routes", () => {
  it("forbids non-admins from inviting members", async () => {
    const { app, setIdentity } = setup();
    setIdentity(asIdentity(memberActor));
    const response = await app.request("/invitations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ organizationId: "org-1", email: "new@church.test", role: "member" }),
    });
    expect(response.status).toBe(403);
    expect(((await response.json()) as any).error.code).toBe("FORBIDDEN");
  });

  it("creates a seven-day invitation for an admin", async () => {
    const { app, setIdentity } = setup();
    setIdentity(asIdentity(sessionActor));
    const response = await app.request("/invitations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ organizationId: "org-1", email: "new@church.test", role: "member" }),
    });
    expect(response.status).toBe(201);
    const data = ((await response.json()) as any).data;
    expect(new Date(data.expiresAt).getTime() - now.getTime()).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it("rate limits repeated invitations", async () => {
    const { app, setIdentity } = setup();
    setIdentity(asIdentity(sessionActor));
    const request = () => app.request("/invitations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ organizationId: "org-1", email: "flood@church.test", role: "member" }),
    });
    for (let index = 0; index < 5; index += 1) await request();
    const response = await request();
    expect(response.status).toBe(429);
    expect(((await response.json()) as any).error.code).toBe("RATE_LIMITED");
  });
});

describe("platform routes", () => {
  it("blocks church admins without platform statements", async () => {
    const { app, setIdentity } = setup();
    setIdentity({ ...asIdentity(sessionActor), ...churchAdminPlatform });
    const response = await app.request("/platform/organizations");
    expect(response.status).toBe(403);
  });

  it("starts an audited impersonation for a super admin", async () => {
    const { app, setIdentity } = setup();
    setIdentity({ ...asIdentity(sessionActor), ...superAdmin });
    const response = await app.request("/platform/impersonation", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetUserId: "target-1" }),
    });
    expect(response.status).toBe(201);
    expect(((await response.json()) as any).data.targetUserId).toBe("target-1");
  });

  it("never serializes the impersonation token and writes a hardened cookie", async () => {
    const { app, setIdentity } = setup();
    setIdentity({ ...asIdentity(sessionActor), ...superAdmin });
    const response = await app.request("/platform/impersonation", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetUserId: "target-1" }),
    });
    const body = await response.text();
    expect(body).not.toContain("sessionToken");
    expect(body).not.toContain("token-1");
    expect(response.headers.get("Set-Cookie")).toContain("HttpOnly");
    expect(response.headers.get("Set-Cookie")).toContain("Secure");
    expect(response.headers.get("Set-Cookie")).toContain("SameSite=Lax");
  });
});

describe("security regression (#1/#2/#3/#7)", () => {
  const invitationForMember = {
    id: "inv-1",
    organizationId: "org-1",
    organizationName: "Igreja",
    email: "member@church.test",
    role: "member" as const,
    status: "pending" as const,
    expiresAt: new Date(now.getTime() + 3600_000),
    inviterId: "admin-1",
    createdAt: now,
  };

  it("ignores the email in the accept body and blocks cross-tenant acceptance", async () => {
    const { app, setIdentity } = setup({ invitations: [invitationForMember] });
    const attacker = createActorContext({
      ...sessionActor,
      userId: "attacker-1",
      email: "attacker@other-church.test",
      role: "member",
    });
    setIdentity(asIdentity(attacker));
    const response = await app.request("/invitations/inv-1/accept", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "member@church.test" }),
    });
    expect(response.status).toBe(403);
    expect(((await response.json()) as any).error.code).toBe("FORBIDDEN");
  });

  it("denies unknown origins by default and rejects wildcard configuration", async () => {
    const { app } = setup({ apiOptions: { allowedOrigins: ["https://app.openministry.online"] } });
    const blocked = await app.request("/health", { headers: { Origin: "https://evil.test" } });
    expect(blocked.headers.get("Access-Control-Allow-Origin") ?? "").toBe("");
    const allowed = await app.request("/health", {
      headers: { Origin: "https://app.openministry.online" },
    });
    expect(allowed.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://app.openministry.online",
    );
    expect(() => corsMiddleware(["*"])).toThrow("wildcard is not allowed");
  });

  it("normalizes /api/v1, is fail-closed and requires profile:write on context switches", () => {
    expect(scopeForRequest("GET", "/api/v1/platform/organizations")).toBe("platform:admin");
    expect(scopeForRequest("POST", "/api/v1/me/context")).toBe("profile:write");
    expect(scopeForRequest("GET", "/api/v1/unmapped")).toBeNull();
    const bearer = {
      actor: createActorContext({ ...sessionActor, authType: "bearer" as const, scopes: ["me:read"] }),
      platformRole: "user" as const,
      platformStatements: [],
    };
    expect(() => assertRequestScope(bearer, "POST", "/api/v1/me/context")).toThrow(
      "Missing required scope: profile:write",
    );
    expect(() => assertRequestScope(bearer, "GET", "/api/v1/unmapped")).toThrow("access denied");
  });

  it("keeps platform:admin out of church-role scopes", () => {
    expect(scopesForChurchRole("owner")).not.toContain("platform:admin");
    expect(scopesForChurchRole("admin")).not.toContain("platform:admin");
    expect(API_SCOPES).toContain("platform:admin");
    expect(PLATFORM_STATEMENTS).toContain("manage-operators");
  });

  it("applies basePath to routes and spec, and hides platform routes when requested", async () => {
    const prefixed = setup({
      apiOptions: { basePath: "/api/v1", hidePlatformRoutes: true },
    });
    const health = await prefixed.app.request("/api/v1/health");
    expect(health.status).toBe(200);
    const spec = (await (await prefixed.app.request("/api/v1/openapi.json")).json()) as any;
    expect(Object.keys(spec.paths).some((path) => path.startsWith("/api/v1/"))).toBe(true);
    expect(Object.keys(spec.paths)).not.toContain("/api/v1/platform/impersonation");
  });

  it("never forwards internal messages on 5xx errors", async () => {
    const response = handleApiError(new Error("DB connection string leaked"), {
      get: () => "req-500",
      json: (body: unknown, status: number) =>
        Response.json(body, { status }) as unknown as Response,
    } as any);
    expect(response.status).toBe(500);
    const body = await response.text();
    expect(body).not.toContain("DB connection string leaked");
    expect(body).toContain("Unexpected internal error.");
  });
});
