import { describe, expect, it } from "bun:test";
import { createActorContext } from "../../shared/actor";
import {
  assertCanEditExperience,
  assertCanManageDepartment,
  assertCanManageLeaders,
  canManageDepartmentAccess,
  canViewExperience,
  departmentAccess,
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

describe("department policy", () => {
  it("allows admins and leaders to manage, never regular members", () => {
    expect(canManageDepartmentAccess(departmentAccess(admin, "dept-1"))).toBe(true);
    expect(canManageDepartmentAccess(departmentAccess(leader, "dept-1"))).toBe(true);
    expect(canManageDepartmentAccess(departmentAccess(member, "dept-1"))).toBe(false);
    expect(() => assertCanManageDepartment(member, "dept-1")).toThrow("Only administrators");
  });

  it("restricts leader assignment to admins", () => {
    expect(() => assertCanManageLeaders(admin)).not.toThrow();
    expect(() => assertCanManageLeaders(leader)).toThrow("Only administrators");
  });

  it("keeps experience private except to admins, leaders and the member itself", () => {
    expect(canViewExperience(admin, "dept-1", "person-2")).toBe(true);
    expect(canViewExperience(leader, "dept-1", "person-2")).toBe(true);
    expect(canViewExperience(member, "dept-1", "person-1")).toBe(true);
    expect(canViewExperience(member, "dept-1", "person-2")).toBe(false);
    expect(() => assertCanEditExperience(member, "dept-1")).toThrow("Only administrators");
  });
});
