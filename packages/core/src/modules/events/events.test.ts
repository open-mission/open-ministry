import { describe, expect, it } from "bun:test";
import { createAppDeps } from "../../container";
import { createActorContext } from "../../shared/actor";
import { FixedClock } from "../../shared/clock";
import { createEvent } from "./use-cases/create-event";
import { updateEvent } from "./use-cases/update-event";
import { deleteEvent } from "./use-cases/delete-event";
import { getEvent } from "./use-cases/get-event";
import { listEvents } from "./use-cases/list-events";

const now = new Date("2026-12-10T10:00:00.000Z");
const base = {
  userId: "admin-1",
  email: "admin@church.test",
  organizationId: "org-1",
  role: "admin" as const,
  requestId: "r1",
  authType: "session" as const,
};
const admin = createActorContext(base);
const member = createActorContext({ ...base, role: "member" });

function setup() {
  const deps = createAppDeps({ clock: new FixedClock(now) });
  return deps;
}

const input = {
  title: "Culto dominical",
  kind: "service" as const,
  startsAt: new Date("2026-12-13T09:00:00.000Z"),
  endsAt: new Date("2026-12-13T11:00:00.000Z"),
  recurrence: "weekly" as const,
  recurrenceInterval: 1,
  departmentIds: [],
};

describe("events", () => {
  it("requires the agenda module and blocks members from creating", async () => {
    const deps = setup();
    await expect(createEvent(deps, admin, input)).rejects.toThrow("disabled");
    await deps.permissions.setModuleEnabled("org-1", "agenda", true);
    await expect(createEvent(deps, member, input)).rejects.toThrow("cannot create events");
  });

  it("updates a single occurrence as override and the whole series separately", async () => {
    const deps = setup();
    await deps.permissions.setModuleEnabled("org-1", "agenda", true);
    const event = await createEvent(deps, admin, input);
    await updateEvent(deps, admin, event.id, { title: "Novo titulo", scope: "single" });
    const afterSingle = await deps.events.findById("org-1", event.id);
    expect(afterSingle?.title).toBe("Novo titulo");
    expect(afterSingle?.isOverride).toBe(true);
    await updateEvent(deps, admin, event.id, { title: "Serie", scope: "series" });
    expect((await deps.events.findById("org-1", event.id))?.title).toBe("Novo titulo");
  });

  it("requires the agenda module for reads as well", async () => {
    const deps = setup();
    await expect(listEvents(deps, admin, {})).rejects.toThrow("disabled");
    await expect(getEvent(deps, admin, "event-1")).rejects.toThrow("disabled");
    await deps.permissions.setModuleEnabled("org-1", "agenda", true);
    expect(await listEvents(deps, admin, {})).toEqual([]);
  });

  it("deletes a single occurrence or the entire series", async () => {
    const deps = setup();
    await deps.permissions.setModuleEnabled("org-1", "agenda", true);
    const event = await createEvent(deps, admin, input);
    await deleteEvent(deps, admin, event.id, "series");
    expect(await deps.events.findById("org-1", event.id)).toBeNull();
  });
});
