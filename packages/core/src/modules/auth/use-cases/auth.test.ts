import { describe, expect, it } from "bun:test";
import { createAppDeps, type AppDeps } from "../../../container";
import { createActorContext } from "../../../shared/actor";
import { collectAuditEvents } from "../../../shared/audit";
import { FixedClock } from "../../../shared/clock";
import { DomainError } from "../../../shared/errors";
import { INVITATION_TTL_DAYS } from "../policy";
import type { InvitationRecord } from "../ports";
import { acceptInvitation } from "./accept-invitation";
import { createInvitation } from "./create-invitation";
import { getMe } from "./get-me";
import { resendInvitation } from "./resend-invitation";
import { saveOnboardingProfile } from "./save-onboarding-profile";
import { switchOrganization } from "./switch-organization";

const now = new Date("2026-01-01T00:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;

const admin = createActorContext({
  userId: "admin-1",
  email: "admin@church.test",
  emailVerified: true,
  organizationId: "org-1",
  role: "admin",
  requestId: "r1",
  authType: "session",
});
const member = createActorContext({ ...admin, userId: "member-1", email: "member@church.test", role: "member" });

function setup(seed: { invitations?: readonly InvitationRecord[] } = {}) {
  const audit = collectAuditEvents();
  const deps: AppDeps = createAppDeps(
    { clock: new FixedClock(now), audit: audit.port },
    {
      users: [
        { id: "admin-1", name: "Admin", email: "admin@church.test", tourCompleted: false, phone: null, birthday: null },
        { id: "member-1", name: "Member", email: "member@church.test", tourCompleted: false, phone: null, birthday: null },
      ],
      memberships: [
        { organizationId: "org-1", organizationName: "Igreja", userId: "admin-1", role: "admin" },
      ],
      organizations: [{ id: "org-1", name: "Igreja", slug: "igreja", createdAt: now }],
      invitations: seed.invitations,
    },
  );
  return { deps, events: audit.events };
}

const invitation = (overrides: Partial<InvitationRecord> = {}): InvitationRecord => ({
  id: "inv-1",
  organizationId: "org-1",
  organizationName: "Igreja",
  email: "member@church.test",
  role: "member",
  status: "pending",
  expiresAt: new Date(now.getTime() + DAY_MS),
  inviterId: "admin-1",
  createdAt: now,
  ...overrides,
});

describe("createInvitation", () => {
  it("sets a seven day expiry and writes an audit event", async () => {
    const { deps, events } = setup();
    const created = await createInvitation(deps, admin, {
      organizationId: "org-1",
      email: "NEW@Church.test",
      role: "member",
    });
    expect(created.email).toBe("new@church.test");
    expect(created.expiresAt.getTime() - now.getTime()).toBe(INVITATION_TTL_DAYS * DAY_MS);
    expect(events.map((event) => event.action)).toContain("invitation.created");
  });

  it("rejects non-admin callers", async () => {
    const { deps } = setup();
    await expect(
      createInvitation(deps, member, { organizationId: "org-1", email: "x@church.test", role: "member" }),
    ).rejects.toBeInstanceOf(DomainError);
  });

  it("rejects invitations while impersonating", async () => {
    const { deps } = setup();
    const impersonating = createActorContext({ ...admin, impersonatorId: "platform-1" });
    await expect(
      createInvitation(deps, impersonating, {
        organizationId: "org-1",
        email: "x@church.test",
        role: "member",
      }),
    ).rejects.toThrow("not allowed while impersonating");
  });

  it("refuses a second pending invitation for the same email", async () => {
    const { deps } = setup({ invitations: [invitation()] });
    await expect(
      createInvitation(deps, admin, { organizationId: "org-1", email: "member@church.test", role: "member" }),
    ).rejects.toThrow("already exists");
  });
});

describe("acceptInvitation", () => {
  it("rejects a session whose verified email differs from the invitation", async () => {
    const { deps } = setup({ invitations: [invitation()] });
    const attacker = createActorContext({ ...member, email: "other@church.test" });
    await expect(acceptInvitation(deps, attacker, "inv-1")).rejects.toThrow(
      "different email address",
    );
  });

  it("rejects unverified emails and impersonated sessions", async () => {
    const { deps } = setup({ invitations: [invitation()] });
    await expect(
      acceptInvitation(deps, createActorContext({ ...member, emailVerified: false }), "inv-1"),
    ).rejects.toThrow("verified email is required");
    await expect(
      acceptInvitation(deps, createActorContext({ ...member, impersonatorId: "operator-1" }), "inv-1"),
    ).rejects.toThrow("Operation unavailable during impersonation");
  });

  it("rejects an expired invitation", async () => {
    const { deps } = setup({
      invitations: [invitation({ expiresAt: new Date(now.getTime() - 1000) })],
    });
    await expect(acceptInvitation(deps, member, "inv-1")).rejects.toThrow("expired");
  });

  it("adds the membership using only session identity", async () => {
    const { deps, events } = setup({ invitations: [invitation()] });
    const mixedCase = createActorContext({ ...member, email: "MEMBER@church.test" });
    const result = await acceptInvitation(deps, mixedCase, "inv-1");
    expect(result).toEqual({ organizationId: "org-1", role: "member" });
    expect(await deps.auth.getActiveOrganizationId("member-1")).toBe("org-1");
    expect((await deps.auth.findInvitation("inv-1"))?.status).toBe("accepted");
    expect((await deps.auth.listMemberships("member-1"))[0].role).toBe("member");
    expect(events.map((event) => event.action)).toContain("invitation.accepted");
  });

  it("blocks a member who already belongs to the organization", async () => {
    const { deps } = setup({ invitations: [invitation()] });
    await deps.auth.addMembership({
      organizationId: "org-1",
      organizationName: "Igreja",
      userId: "member-1",
      role: "member",
    });
    await expect(acceptInvitation(deps, member, "inv-1")).rejects.toThrow("already a member");
  });
});

describe("resendInvitation", () => {
  it("extends the seven day window and records an audit event", async () => {
    const { deps, events } = setup({
      invitations: [invitation({ expiresAt: new Date(now.getTime() - 1000) })],
    });
    const result = await resendInvitation(deps, admin, "inv-1");
    expect(result.expiresAt.getTime() - now.getTime()).toBe(INVITATION_TTL_DAYS * DAY_MS);
    expect((await deps.auth.findInvitation("inv-1"))?.status).toBe("canceled");
    expect(events.map((event) => event.action)).toContain("invitation.resent");
  });
});

describe("getMe", () => {
  it("exposes the active context and derives scopes from the church role", async () => {
    const { deps } = setup();
    const view = await getMe(deps, admin);
    expect(view.context.organizationId).toBe("org-1");
    expect(view.context.role).toBe("admin");
    expect(view.context.scopes).toContain("music:read");
    expect(view.context.scopes).not.toContain("platform:admin");
    expect(view.organizations).toHaveLength(1);
    expect(view.isImpersonating).toBe(false);
  });
});

describe("switchOrganization", () => {
  it("rejects a non-member", async () => {
    const { deps } = setup();
    await expect(switchOrganization(deps, member, "org-1")).rejects.toThrow("not a member");
  });
});

describe("saveOnboardingProfile", () => {
  it("rejects an invalid Brazilian phone number", async () => {
    const { deps } = setup();
    await expect(
      saveOnboardingProfile(deps, admin, { phone: "123", birthday: "1990-01-01" }),
    ).rejects.toBeInstanceOf(DomainError);
  });

  it("stores a valid phone and birthday", async () => {
    const { deps } = setup();
    await saveOnboardingProfile(deps, admin, {
      phone: "(11) 99999-1234",
      birthday: "1990-01-01",
    });
    expect((await deps.auth.getUser("admin-1"))?.phone).toBe("(11) 99999-1234");
  });
});
