import { describe, expect, it } from "bun:test";
import { createAppDeps } from "../../container";
import { createActorContext } from "../../shared/actor";
import { FixedClock } from "../../shared/clock";
import { deleteTemplate } from "./use-cases/templates";
import { createPlanItem } from "./use-cases/manage-items";
import { importPlan } from "./use-cases/import-export";

const now = new Date("2026-12-10T10:00:00.000Z");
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
  const deps = createAppDeps({ clock: new FixedClock(now) });
  return deps;
}

async function seed(deps: ReturnType<typeof setup>) {
  await deps.permissions.setModuleEnabled("org-1", "schedules", true);
  const event = await deps.events.create("org-1", {
    title: "Culto",
    kind: "service",
    startsAt: new Date("2026-12-13T09:00:00.000Z"),
    endsAt: new Date("2026-12-13T11:00:00.000Z"),
    recurrence: "none",
    recurrenceInterval: 1,
    departmentIds: [],
  });
  const template = await deps.plans.saveTemplate("org-1", "Padrao", []);
  return { event, template };
}

describe("plan security", () => {
  it("restricts template deletion to non-impersonated admins with the module enabled", async () => {
    const deps = setup();
    const { template } = await seed(deps);
    await expect(deleteTemplate(deps, member, template.id)).rejects.toThrow("Only church administrators");
    await expect(
      deleteTemplate(deps, createActorContext({ ...admin, impersonatorId: "op-1" }), template.id),
    ).rejects.toThrow("impersonation");
    await deps.permissions.setModuleEnabled("org-1", "schedules", false);
    await expect(deleteTemplate(deps, admin, template.id)).rejects.toThrow("disabled");
    await deps.permissions.setModuleEnabled("org-1", "schedules", true);
    await expect(deleteTemplate(deps, admin, template.id)).resolves.toEqual({ id: template.id });
  });

  it("drops foreign song references on JSON import", async () => {
    const deps = setup();
    const { event } = await seed(deps);
    await createPlanItem(deps, admin, event.id, {
      type: "item",
      title: "Musica",
      durationSeconds: 120,
      songId: "foreign-song",
    });
    await importPlan(deps, admin, event.id, {
      items: [{ type: "item", title: "Imported", durationSeconds: 60, songId: "foreign-song" }],
    });
    const items = await deps.plans.listItems("org-1", event.id);
    expect(items).toHaveLength(1);
    expect(items[0].songId).toBeNull();
    expect(items[0].personId).toBeNull();
  });
});
