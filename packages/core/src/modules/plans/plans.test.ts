import { describe, expect, it } from "bun:test";
import { createAppDeps } from "../../container";
import { createActorContext } from "../../shared/actor";
import { FixedClock } from "../../shared/clock";
import { computePlanTimes } from "./time";
import { createPlanItem, reorderPlanItems } from "./use-cases/manage-items";
import { getPlan as readPlan } from "./use-cases/get-plan";
import { saveAsTemplate, applyTemplate } from "./use-cases/templates";
import { getPublicPlan, toggleShare } from "./use-cases/share";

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
  return deps.events.create("org-1", {
    title: "Culto",
    kind: "service",
    startsAt: new Date("2026-12-13T09:00:00.000Z"),
    endsAt: new Date("2026-12-13T11:00:00.000Z"),
    recurrence: "none",
    recurrenceInterval: 1,
    departmentIds: [],
  });
}

describe("plans", () => {
  it("calculates times: sections do not advance the clock", () => {
    const items = [
      { id: "s", organizationId: "org", eventId: "e", sectionId: null, type: "header" as const, title: "Abertura", description: null, passage: null, passageNote: null, durationSeconds: 0, order: 0, personId: null, customResponsible: null, songId: null },
      { id: "i", organizationId: "org", eventId: "e", sectionId: "s", type: "item" as const, title: "Musica", description: null, passage: null, passageNote: null, durationSeconds: 300, order: 1, personId: null, customResponsible: null, songId: null },
    ];
    const timed = computePlanTimes(new Date("2026-12-13T09:00:00.000Z"), items);
    expect(timed[0].calculatedStartTime.getTime()).toBe(timed[1].calculatedStartTime.getTime());
    expect(timed[1].calculatedEndTime.getTime() - timed[1].calculatedStartTime.getTime()).toBe(300000);
  });

  it("requires the schedules module and admin/leadership to edit", async () => {
    const deps = createAppDeps({ clock: new FixedClock(now) });
    const event = await deps.events.create("org-1", {
      title: "Culto",
      kind: "service",
      startsAt: new Date("2026-12-13T09:00:00.000Z"),
      endsAt: new Date("2026-12-13T11:00:00.000Z"),
      recurrence: "none",
      recurrenceInterval: 1,
      departmentIds: [],
    });
    await expect(createPlanItem(deps, admin, event.id, { type: "item", title: "A", durationSeconds: 60 })).rejects.toThrow("disabled");
    await deps.permissions.setModuleEnabled("org-1", "schedules", true);
    await expect(createPlanItem(deps, member, event.id, { type: "item", title: "A", durationSeconds: 60 })).rejects.toThrow("cannot manage this event plan");
  });

  it("creates, reorders and applies templates", async () => {
    const deps = setup();
    const event = await seed(deps);
    await createPlanItem(deps, admin, event.id, { type: "header", title: "Abertura", durationSeconds: 0 });
    const item = await createPlanItem(deps, admin, event.id, { type: "item", title: "Musica", durationSeconds: 180 });
    const template = await saveAsTemplate(deps, admin, event.id, { name: "Padrao" });
    const read = await readPlan(deps, admin, event.id);
    expect(read.items).toHaveLength(2);
    await reorderPlanItems(deps, admin, event.id, { orderedIds: [item.id] });
    await applyTemplate(deps, admin, event.id, template.id);
    expect((await readPlan(deps, admin, event.id)).items).toHaveLength(2);
  });

  it("generates a share token and only exposes it through the public contract", async () => {
    const deps = setup();
    const event = await seed(deps);
    const share = await toggleShare(deps, admin, event.id, { enabled: true, allowPdf: true, regenerate: false });
    expect(share.token?.length).toBeGreaterThan(16);
    await expect(getPublicPlan(deps, "short")).rejects.toThrow("Shared plan not found");
  });
});

