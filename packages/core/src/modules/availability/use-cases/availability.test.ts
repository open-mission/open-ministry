import { describe, expect, it } from "bun:test";
import { createAppDeps } from "../../../container";
import { createInMemoryAvailabilityRepository } from "../repository";
import { createActorContext } from "../../../shared/actor";
import { FixedClock } from "../../../shared/clock";
import { saveWeekly } from "./save-weekly";
import { getWeekly } from "./get-weekly";
import { getTeamAvailability } from "./get-team-availability";
import { listUnavailability, saveUnavailability } from "./manage-unavailability";

const now = new Date("2026-06-15T12:00:00.000Z");
const base = {
  userId: "u1",
  email: "user@church.test",
  organizationId: "org-1",
  personId: "person-1",
  role: "member" as const,
  requestId: "r1",
  authType: "session" as const,
};
const member = createActorContext(base);
const leader = createActorContext({ ...base, ledDepartmentIds: ["dept-1"] });
const admin = createActorContext({ ...base, role: "admin" });

function setup() {
  return createAppDeps({ clock: new FixedClock(now) });
}

describe("availability use cases", () => {
  it("always returns seven days and accepts a validated batch", async () => {
    const deps = setup();
    const empty = await getWeekly(deps, member);
    expect(empty.days).toHaveLength(7);
    const result = await saveWeekly(deps, member, {
      days: [{ dayOfWeek: 1, periods: ["morning", "evening"], notes: "free" }],
    });
    expect(result.saved).toBe(1);
    const saved = await getWeekly(deps, member);
    expect(saved.days.find((day) => day.dayOfWeek === 1)?.informed).toBe(true);
    expect(saved.days.find((day) => day.dayOfWeek === 2)?.informed).toBe(false);
  });

  it("rejects duplicate days and impersonated writes", async () => {
    const deps = setup();
    await expect(
      saveWeekly(deps, member, {
        days: [
          { dayOfWeek: 1, periods: ["morning"] },
          { dayOfWeek: 1, periods: ["evening"] },
        ],
      }),
    ).rejects.toThrow();
    const impersonating = createActorContext({ ...member, impersonatorId: "platform-1" });
    await expect(
      saveWeekly(deps, impersonating, { days: [{ dayOfWeek: 1, periods: ["morning"] }] }),
    ).rejects.toThrow("impersonation");
  });

  it("does not expose another member's weekly notes to a peer", async () => {
    const deps = setup();
    await expect(getWeekly(deps, member, "person-2")).rejects.toThrow("cannot view availability");
  });

  it("requires periods when a block is not all-day", async () => {
    const deps = setup();
    await expect(
      saveUnavailability(deps, member, { date: "2026-06-20", allDay: false, periods: [] }),
    ).rejects.toThrow("Periods are required");
    const saved = await saveUnavailability(deps, member, {
      date: "2026-06-20",
      allDay: false,
      periods: ["morning"],
      reason: "medical",
    });
    expect(saved.allDay).toBe(false);
    expect(saved.reason).toBe("medical");
  });

  it("never degrades an empty allow-list into an organization-wide query", async () => {
    const deps = setup();
    await deps.availability.saveUnavailability("org-1", "person-2", {
      date: "2026-06-20",
      allDay: true,
      periods: [],
      reason: "private",
    });
    const noPerson = createActorContext({ ...member, personId: null });
    expect(await getTeamAvailability(deps, noPerson, { from: "2026-06-01", to: "2026-06-30" })).toEqual([]);
    const otherDepartment = await getTeamAvailability(deps, leader, {
      from: "2026-06-01",
      to: "2026-06-30",
      departmentId: "dept-9",
    });
    expect(otherDepartment).toEqual([]);
    expect(
      await deps.availability.findByDate("org-1", "2026-06-01", "2026-06-30", []),
    ).toEqual([]);
  });

  it("validates the date range with a domain validation error", async () => {
    const deps = setup();
    await expect(
      getTeamAvailability(deps, admin, { from: "2026-06-30", to: "2026-06-01" }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("hides reasons from leaders in the aggregated view", async () => {
    const deps = setup();
    await deps.availability.saveUnavailability("org-1", "person-2", {
      date: "2026-06-20",
      allDay: true,
      periods: [],
      reason: "private reason",
    });
    const leaderView = await getTeamAvailability(deps, leader, { from: "2026-06-01", to: "2026-06-30" });
    const adminView = await getTeamAvailability(deps, admin, { from: "2026-06-01", to: "2026-06-30" });
    expect(leaderView.length).toBe(0);
    expect(adminView[0].reason).toBe("private reason");
    await expect(listUnavailability(deps, member, "person-2")).rejects.toThrow("cannot view availability");
  });

  it("includes members of led departments and honors the department filter", async () => {
    const clock = new FixedClock(now);
    const deps = createAppDeps({
      clock,
      availability: createInMemoryAvailabilityRepository(clock, {
        departmentMembers: { "dept-1": ["person-2"] },
      }),
    });
    await deps.availability.saveUnavailability("org-1", "person-2", {
      date: "2026-06-20",
      allDay: true,
      periods: [],
      reason: "private reason",
    });
    const leaderView = await getTeamAvailability(deps, leader, { from: "2026-06-01", to: "2026-06-30" });
    expect(leaderView).toHaveLength(1);
    expect(leaderView[0].reason).toBeNull();
    const filtered = await getTeamAvailability(deps, leader, {
      from: "2026-06-01",
      to: "2026-06-30",
      departmentId: "dept-1",
    });
    expect(filtered).toHaveLength(1);
    const otherDepartment = await getTeamAvailability(deps, leader, {
      from: "2026-06-01",
      to: "2026-06-30",
      departmentId: "dept-9",
    });
    expect(otherDepartment).toHaveLength(0);
  });
});
