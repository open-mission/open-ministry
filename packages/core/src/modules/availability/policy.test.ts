import { describe, expect, it } from "bun:test";
import { createActorContext } from "../../shared/actor";
import {
  assertCanEditTarget,
  canManageTarget,
  canReadTarget,
  revealReason,
} from "./policy";

const base = {
  userId: "u1",
  email: "user@church.test",
  organizationId: "org-1",
  personId: "person-1",
  role: "member" as const,
  requestId: "r1",
  authType: "session" as const,
};
const admin = createActorContext({ ...base, role: "admin" });
const member = createActorContext(base);
const leader = createActorContext({ ...base, ledDepartmentIds: ["dept-1"] });

describe("availability policy", () => {
  it("lets users edit their own grid and leaders edit managed members", () => {
    expect(canManageTarget(member, "person-1")).toBe(true);
    expect(canManageTarget(member, "person-2", ["dept-1"])).toBe(false);
    expect(canManageTarget(leader, "person-2", ["dept-1"])).toBe(true);
    expect(canManageTarget(admin, "person-2")).toBe(true);
    expect(() => assertCanEditTarget(member, "person-2")).toThrow("cannot edit availability");
  });

  it("does not let peers read weekly notes even in the same department", () => {
    const sameDepartment = createActorContext({ ...base, departmentIds: ["dept-1"] });
    expect(canReadTarget(sameDepartment, "person-2", ["dept-1"])).toBe(false);
    expect(canManageTarget(sameDepartment, "person-2", ["dept-1"])).toBe(false);
  });

  it("hides private reasons from leaders but not from the owner or admins", () => {
    expect(revealReason(leader, "person-2", "medical")).toBeNull();
    expect(revealReason(member, "person-1", "medical")).toBe("medical");
    expect(revealReason(admin, "person-2", "medical")).toBe("medical");
  });

  it("blocks impersonated sessions from editing", () => {
    expect(() =>
      assertCanEditTarget(createActorContext({ ...admin, impersonatorId: "operator-1" }), "person-2"),
    ).toThrow("impersonation");
  });
});
