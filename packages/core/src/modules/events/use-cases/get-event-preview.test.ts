import { describe, expect, it } from "bun:test";
import { createAppDeps } from "../../../container";
import { createActorContext } from "../../../shared/actor";
import { getEventPreview } from "./get-event-preview";

describe("getEventPreview", () => {
  it("returns the calendar preview contract with ISO dates", async () => {
    const deps = createAppDeps();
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
    const actor = createActorContext({
      userId: "admin-1", email: "admin@example.org", organizationId: "org-1", role: "admin",
      requestId: "request-1", authType: "session",
    });

    expect(await getEventPreview(deps, actor, event.id)).toEqual({
      eventId: event.id,
      kind: "service",
      title: "Culto",
      startsAt: "2026-12-13T09:00:00.000Z",
      endsAt: "2026-12-13T11:00:00.000Z",
      location: null,
      description: null,
      href: `/events/${event.id}`,
      coverage: { assigned: 0, total: 0 },
      departmentCoverage: [],
      assignments: [],
      songs: [],
      planItems: [],
    });
  });

  it("returns null for missing and inaccessible events", async () => {
    const deps = createAppDeps();
    await deps.permissions.setModuleEnabled("org-1", "agenda", true);
    const event = await deps.events.create("org-1", {
      title: "Culto", kind: "service", startsAt: new Date("2026-12-13T09:00:00.000Z"),
      endsAt: new Date("2026-12-13T11:00:00.000Z"), recurrence: "none", recurrenceInterval: 1, departmentIds: [],
    });
    const actor = createActorContext({
      userId: "member-1", email: "member@example.org", organizationId: "org-1", role: "member",
      requestId: "request-2", authType: "session",
    });
    expect(await getEventPreview(deps, actor, "missing")).toBeNull();
    await deps.permissions.setModuleEnabled("org-1", "agenda", false);
    expect(await getEventPreview(deps, actor, event.id)).toBeNull();
  });
});
