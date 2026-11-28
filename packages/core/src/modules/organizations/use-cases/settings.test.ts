import { describe, expect, it } from "bun:test";
import { createAppDeps } from "../../../container";
import { createActorContext } from "../../../shared/actor";
import { collectAuditEvents } from "../../../shared/audit";
import { FixedClock } from "../../../shared/clock";
import { DomainError } from "../../../shared/errors";
import { getSettings } from "./get-settings";
import { setModuleEnabled } from "./set-module-enabled";
import { updateChurchSettings } from "./update-church-settings";
import { updateUserPreferences } from "./update-user-preferences";

const now = new Date("2026-01-01T00:00:00.000Z");
const admin = createActorContext({
  userId: "admin-1",
  email: "admin@church.test",
  organizationId: "org-1",
  role: "admin",
  requestId: "r1",
  authType: "session",
});
const member = createActorContext({ ...admin, role: "member" });

function setup() {
  const audit = collectAuditEvents();
  const deps = createAppDeps(
    { clock: new FixedClock(now), audit: audit.port },
    {
      organizations: [{ id: "org-1", name: "Igreja", slug: "igreja", createdAt: now }],
    },
  );
  return { deps, events: audit.events };
}

describe("getSettings", () => {
  it("combines church profile, user preferences and module state", async () => {
    const { deps } = setup();
    const view = await getSettings(deps, admin);
    expect(view.organization).toEqual({ id: "org-1", name: "Igreja", slug: "igreja" });
    expect(view.user.preferences.theme).toBe("system");
    expect(view.modules.map((module) => module.key)).toContain("music");
    expect(view.modules.every((module) => module.enabled === false)).toBe(true);
    expect(view.canManage).toBe(true);
  });

  it("requires an active organization", async () => {
    const { deps } = setup();
    await expect(getSettings(deps, createActorContext({ ...admin, organizationId: null }))).rejects.toBeInstanceOf(DomainError);
  });
});

describe("updateChurchSettings", () => {
  it("allows an admin and records an audit event", async () => {
    const { deps, events } = setup();
    const result = await updateChurchSettings(deps, admin, { name: "Nova Igreja" });
    expect(result.name).toBe("Nova Igreja");
    expect(events.map((event) => event.action)).toContain("organization.settings_updated");
  });

  it("rejects members", async () => {
    const { deps } = setup();
    await expect(updateChurchSettings(deps, member, { name: "Hack" })).rejects.toThrow(
      "Only church administrators",
    );
  });
});

describe("updateUserPreferences", () => {
  it("lets any member change personal preferences", async () => {
    const { deps, events } = setup();
    const result = await updateUserPreferences(deps, member, {
      theme: "dark",
      locale: "pt-BR",
      emailNotifications: false,
      whatsappNotifications: true,
    });
    expect(result.theme).toBe("dark");
    expect(events.map((event) => event.action)).toContain("user.preferences_updated");
  });
});

describe("setModuleEnabled", () => {
  it("toggles a module and invalidates it through the same permission repository", async () => {
    const { deps, events } = setup();
    await setModuleEnabled(deps, admin, { moduleKey: "music", enabled: true });
    expect(await deps.permissions.isModuleEnabled("org-1", "music")).toBe(true);
    const view = await getSettings(deps, admin);
    expect(view.modules.find((module) => module.key === "music")?.enabled).toBe(true);
    expect(events.map((event) => event.action)).toContain("organization.module_toggled");
  });

  it("rejects members", async () => {
    const { deps } = setup();
    await expect(
      setModuleEnabled(deps, member, { moduleKey: "music", enabled: true }),
    ).rejects.toBeInstanceOf(DomainError);
  });
});
