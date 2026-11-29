import { describe, expect, it } from "bun:test";
import {
  assertCanManagePeople,
  assertCanSaveMood,
  assertCanViewMoodOverview,
  assertCanViewPastoral,
  canViewPerson,
} from "./policy";
import { createActorContext } from "../../shared/actor";
import type { PersonRecord } from "./ports";

const base = {
  userId: "u1",
  email: "admin@church.test",
  emailVerified: true,
  organizationId: "org-1",
  personId: "person-1",
  role: "member" as const,
  requestId: "r1",
  authType: "session" as const,
};
const admin = createActorContext({ ...base, role: "admin" });
const member = createActorContext(base);
const leader = createActorContext({ ...base, ledDepartmentIds: ["dept-1"] });
const target = {
  id: "person-2",
  organizationId: "org-1",
  userId: "u2",
  name: "Target",
  email: "target@church.test",
  phone: null,
  birthday: null,
  createdAt: new Date(),
  updatedAt: new Date(),
} as PersonRecord;

describe("people policy", () => {
  it("restricts management to admins and blocks impersonation", () => {
    expect(() => assertCanManagePeople(admin)).not.toThrow();
    expect(() => assertCanManagePeople(member)).toThrow("Only church administrators");
    expect(() =>
      assertCanManagePeople(createActorContext({ ...admin, impersonatorId: "operator-1" })),
    ).toThrow("impersonation");
  });

  it("lets the person, admins and leaders see a profile — but not unrelated members", () => {
    expect(canViewPerson(admin, target, [])).toBe(true);
    expect(canViewPerson(member, { ...target, id: "person-1", userId: "u1" }, [])).toBe(true);
    expect(canViewPerson(leader, target, ["dept-1"])).toBe(true);
    expect(canViewPerson(member, target, ["dept-1"])).toBe(false);
    expect(() => assertCanViewPastoral(member, target, [])).toThrow("restricted");
  });

  it("limits the mood overview to leaders and admins", () => {
    expect(() => assertCanViewMoodOverview(admin)).not.toThrow();
    expect(() => assertCanViewMoodOverview(leader)).not.toThrow();
    expect(() => assertCanViewMoodOverview(member)).toThrow("restricted to church leaders");
  });

  it("allows recording only your own mood", () => {
    expect(() => assertCanSaveMood(member, { ...target, id: "person-1" })).not.toThrow();
    expect(() => assertCanSaveMood(member, target)).toThrow("only record your own daily mood");
  });
});
