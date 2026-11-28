import { describe, expect, it } from "bun:test";
import { createAppDeps } from "../../../container";
import { createActorContext } from "../../../shared/actor";
import { collectAuditEvents } from "../../../shared/audit";
import { FixedClock } from "../../../shared/clock";
import { DomainError } from "../../../shared/errors";
import type { PlatformActor } from "../policy";
import type { ImpersonationPort } from "../ports";
import { impersonateMember } from "./impersonate-member";
import { listPlatformAuditLogs } from "./list-audit-logs";
import { listPlatformOrganizations } from "./list-organizations";
import { stopImpersonating } from "./stop-impersonating";
import { upsertWhatsappProvider } from "./manage-whatsapp";

const now = new Date("2026-01-01T00:00:00.000Z");

const base = {
  userId: "platform-1",
  email: "super@platform.test",
  organizationId: null,
  role: "member" as const,
  requestId: "r1",
  authType: "session" as const,
};

const superAdmin: PlatformActor = {
  ...createActorContext(base),
  platformRole: "super_admin",
  platformStatements: ["access", "manage-integrations", "manage-plans", "manage-organizations", "manage-operators", "read-audit"],
};

const churchAdmin: PlatformActor = {
  ...createActorContext({ ...base, userId: "admin-1", email: "admin@church.test", organizationId: "org-1", role: "admin" }),
  platformRole: "admin",
  platformStatements: [],
};

function setup(impersonation?: ImpersonationPort) {
  const audit = collectAuditEvents();
  const deps = createAppDeps(
    { clock: new FixedClock(now), audit: audit.port, impersonation },
    {
      organizations: [{ id: "org-1", name: "Igreja", slug: "igreja", createdAt: now }],
      platform: {
        organizations: [{ id: "org-1", name: "Igreja", slug: "igreja", planId: "free", memberCount: 12, createdAt: now }],
        plans: [{ id: "free", name: "Gratuito", features: { whatsapp_max_instances: 1 } }],
        users: [
          { userId: "platform-1", email: "super@platform.test", name: "Super", isSuperAdmin: true, isBootstrap: false, organizationIds: [] },
          { userId: "target-1", email: "target@church.test", name: "Target", isSuperAdmin: false, isBootstrap: false, organizationIds: ["org-1"] },
          { userId: "operator-1", email: "operator@platform.test", name: "Operator", isSuperAdmin: true, isBootstrap: false, organizationIds: ["org-1"] },
        ],
      },
    },
  );
  return { deps, events: audit.events };
}

describe("platform access", () => {
  it("blocks admin-role callers from platform management", async () => {
    const { deps } = setup();
    await expect(listPlatformOrganizations(deps, churchAdmin)).rejects.toThrow("Platform permission required");
  });

  it("lists organizations for a super admin", async () => {
    const { deps } = setup();
    const organizations = await listPlatformOrganizations(deps, superAdmin);
    expect(organizations).toHaveLength(1);
    expect(organizations[0].planId).toBe("free");
  });

  it("blocks platform actions during impersonation", async () => {
    const { deps } = setup();
    const impersonating = createActorContext({ ...superAdmin, impersonatorId: "admin-1" }) as PlatformActor;
    await expect(listPlatformOrganizations(deps, impersonating)).rejects.toThrow("not allowed while impersonating");
  });
});

describe("WhatsApp providers", () => {
  it("never returns the raw token", async () => {
    const { deps } = setup();
    const provider = await upsertWhatsappProvider(deps, superAdmin, {
      organizationId: "org-1",
      instanceName: "principal",
      managedByPlatform: true,
      instanceToken: "super-secret-token",
    });
    expect(provider.maskedToken).toBe("••••oken");
    expect(JSON.stringify(provider)).not.toContain("super-secret-token");
  });
});

describe("impersonation", () => {
  const fakeImpersonation: ImpersonationPort = {
    async start() {
      return { sessionToken: "token-1", expiresAt: now };
    },
    async stop() {},
  };

  it("rejects self-impersonation and platform operator targets", async () => {
    const { deps } = setup(fakeImpersonation);
    await expect(impersonateMember(deps, superAdmin, "platform-1")).rejects.toThrow("yourself");
    await expect(impersonateMember(deps, superAdmin, "operator-1")).rejects.toThrow("cannot be impersonated");
  });

  it("audits the impersonation and preserves the active organization", async () => {
    const { deps, events } = setup(fakeImpersonation);
    const result = await impersonateMember(deps, superAdmin, "target-1");
    expect(result.sessionToken).toBe("token-1");
    expect(result.activeOrganizationId).toBeNull();
    expect(events.map((event) => event.action)).toContain("platform.impersonation_started");
    expect(events[0].metadata?.targetUserId).toBe("target-1");
  });

  it("requires an active impersonation to stop", async () => {
    const { deps } = setup(fakeImpersonation);
    await expect(stopImpersonating(deps, superAdmin)).rejects.toBeInstanceOf(DomainError);
  });
});

describe("platform audit logs", () => {
  it("requires read-audit and paginates entries", async () => {
    const deps = createAppDeps(
      { clock: new FixedClock(now) },
      {
        platform: {
          audit: [
            {
              id: "audit-1",
              actorUserId: "platform-1",
              actorEmail: "super@platform.test",
              action: "plan.saved",
              targetType: "organization",
              targetId: "org-1",
              summary: "Plan changed",
              occurredAt: now,
            },
          ],
        },
      },
    );
    const withoutAccess = { ...superAdmin, platformStatements: [] } as PlatformActor;
    await expect(
      listPlatformAuditLogs(deps, withoutAccess, {}),
    ).rejects.toBeInstanceOf(DomainError);
    const page = await listPlatformAuditLogs(deps, superAdmin, { limit: 10 });
    expect(page.items.length).toBe(1);
    expect(page.meta.total).toBe(1);
  });
});
