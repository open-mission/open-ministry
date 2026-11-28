import { describe, expect, it } from "bun:test";
import {
  canDelegateRolePermission,
  evaluatePermission,
  type PermissionSnapshot,
} from "./policy";
import { createActorContext } from "../../shared/actor";
import { buildDefaultPermissionPolicy, getPolicyActionEnabled } from "./defaults";

const base: PermissionSnapshot = {
  moduleKey: "agenda",
  action: "read",
  isOrganizationModuleEnabled: true,
  userRole: "member",
  userId: "u1",
};

describe("default permission policy", () => {
  const policy = buildDefaultPermissionPolicy();

  it("gives admins every catalogued action", () => {
    for (const module of ["agenda", "schedules", "music", "announcements", "tasks", "rehearsals"] as const) {
      for (const action of Object.keys(policy.admin[module])) {
        expect(policy.admin[module][action]).toBe(true);
      }
    }
  });

  it("denies leaders organization-wide actions but allows department leadership", () => {
    expect(getPolicyActionEnabled(policy, "leader", "schedules", "manageTemplates")).toBe(false);
    expect(getPolicyActionEnabled(policy, "leader", "agenda", "createEvent")).toBe(true);
    expect(getPolicyActionEnabled(policy, "leader", "music", "updateSong")).toBe(false);
  });

  it("denies members mutation actions but keeps self-service ones", () => {
    expect(getPolicyActionEnabled(policy, "member", "agenda", "createEvent")).toBe(false);
    expect(getPolicyActionEnabled(policy, "member", "schedules", "manageOwnAvailability")).toBe(true);
    expect(getPolicyActionEnabled(policy, "member", "tasks", "update")).toBe(true);
  });
});

describe("evaluatePermission", () => {
  it("rejects actions that are not in the catalog", () => {
    expect(evaluatePermission({ ...base, action: " nuke " })).toBe(false);
  });

  it("treats a disabled module as an absolute barrier, even for admins", () => {
    expect(evaluatePermission({ ...base, userRole: "admin", isOrganizationModuleEnabled: false })).toBe(false);
  });

  it("allows admins by policy but rejects a department outside the organization", () => {
    expect(evaluatePermission({ ...base, userRole: "admin", action: "createEvent" })).toBe(true);
    expect(
      evaluatePermission({
        ...base,
        userRole: "admin",
        action: "createEvent",
        departmentContext: {
          departmentId: "dept-2",
          departmentBelongsToOrganization: false,
          isModuleActiveInDepartment: true,
          isUserMember: true,
          isUserLeader: true,
          hasActiveGrant: false,
        },
      }),
    ).toBe(false);
  });

  it("blocks self-scoped actions targeting another person", () => {
    expect(
      evaluatePermission({
        ...base,
        moduleKey: "schedules",
        action: "manageOwnAvailability",
        userPersonId: "person-1",
        scope: { targetPersonId: "person-2" },
      }),
    ).toBe(false);
    expect(
      evaluatePermission({
        ...base,
        moduleKey: "schedules",
        action: "manageOwnAvailability",
        userPersonId: "person-1",
        scope: { targetPersonId: "person-1" },
      }),
    ).toBe(true);
  });

  it("requires an active led music department to create songs", () => {
    expect(
      evaluatePermission({ ...base, moduleKey: "music", action: "createSong" }),
    ).toBe(false);
    expect(
      evaluatePermission({
        ...base,
        moduleKey: "music",
        action: "createSong",
        userHasActiveLedMusicDepartment: true,
      }),
    ).toBe(true);
  });

  it("uses leader policy only for members of the department", () => {
    const departmentContext = {
      departmentId: "dept-1",
      departmentBelongsToOrganization: true,
      isModuleActiveInDepartment: true,
      isUserMember: true,
      isUserLeader: true,
      hasActiveGrant: false,
    };
    expect(
      evaluatePermission({ ...base, action: "createEvent", departmentContext }),
    ).toBe(true);
    expect(
      evaluatePermission({
        ...base,
        action: "createEvent",
        departmentContext: { ...departmentContext, isUserMember: false },
      }),
    ).toBe(false);
  });

  it("lets an active department grant override the member policy", () => {
    expect(
      evaluatePermission({
        ...base,
        action: "createEvent",
        departmentContext: {
          departmentId: "dept-1",
          departmentBelongsToOrganization: true,
          isModuleActiveInDepartment: true,
          isUserMember: true,
          isUserLeader: false,
          hasActiveGrant: true,
        },
      }),
    ).toBe(true);
  });

  it("uses member policy for events without departments", () => {
    expect(
      evaluatePermission({
        ...base,
        action: "createEvent",
        eventContext: {
          eventBelongsToOrganization: true,
          departmentIds: [],
          departments: [],
        },
      }),
    ).toBe(false);
  });

  it("requires an active department to read a departmental module", () => {
    expect(evaluatePermission({ ...base, moduleKey: "rehearsals", action: "read" })).toBe(false);
    expect(
      evaluatePermission({
        ...base,
        moduleKey: "rehearsals",
        action: "read",
        userHasAnyActiveDepartmentForModule: true,
      }),
    ).toBe(true);
  });
});

describe("canDelegateRolePermission", () => {
  const admin = createActorContext({
    userId: "u1",
    email: "admin@church.test",
    organizationId: "org-1",
    role: "admin",
    requestId: "r1",
    authType: "session",
  });
  const member = createActorContext({ ...admin, role: "member" });

  it("only allows admins to delegate", () => {
    expect(canDelegateRolePermission(member, "agenda", "createEvent", "leader")).toBe(false);
    expect(canDelegateRolePermission(admin, "agenda", "createEvent", "leader")).toBe(true);
  });

  it("never delegates non-delegable actions to non-admins", () => {
    expect(canDelegateRolePermission(admin, "schedules", "manageTemplates", "leader")).toBe(false);
    expect(canDelegateRolePermission(admin, "schedules", "manageTemplates", "admin")).toBe(true);
  });
});
