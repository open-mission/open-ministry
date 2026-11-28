import { describe, expect, it } from "bun:test";
import {
  createActorContext,
  hasScope,
  isDepartmentLeader,
  isImpersonating,
  isOrganizationAdmin,
  requireNotImpersonating,
  requireOrganizationId,
  requireSameOrganization,
  requireScope,
} from "./actor";
import { DomainError } from "./errors";

const base = {
  userId: "user-1",
  email: "leader@church.test",
  organizationId: "org-1",
  role: "member" as const,
  requestId: "req-1",
  authType: "session" as const,
};

describe("createActorContext", () => {
  it("defaults department ids, led departments and scopes to empty lists", () => {
    const actor = createActorContext(base);
    expect(actor.departmentIds).toEqual([]);
    expect(actor.ledDepartmentIds).toEqual([]);
    expect(actor.scopes).toEqual([]);
  });

  it("rejects a missing user id", () => {
    expect(() => createActorContext({ ...base, userId: "" })).toThrow(DomainError);
  });

  it("rejects an unsupported auth type", () => {
    expect(() => createActorContext({ ...base, authType: "magic" as never })).toThrow(
      "Unsupported authentication type.",
    );
  });
});

describe("actor policies", () => {
  it("treats owner and admin as organization admins, member as non-admin", () => {
    expect(isOrganizationAdmin(createActorContext({ ...base, role: "owner" }))).toBe(true);
    expect(isOrganizationAdmin(createActorContext({ ...base, role: "admin" }))).toBe(true);
    expect(isOrganizationAdmin(createActorContext(base))).toBe(false);
  });

  it("derives department leadership from ledDepartmentIds", () => {
    const actor = createActorContext({ ...base, ledDepartmentIds: ["dept-1"] });
    expect(isDepartmentLeader(actor, "dept-1")).toBe(true);
    expect(isDepartmentLeader(actor, "dept-2")).toBe(false);
  });

  it("enforces scopes and active organization", () => {
    const actor = createActorContext({ ...base, scopes: ["songs:read"] });
    expect(hasScope(actor, "songs:read")).toBe(true);
    expect(() => requireScope(actor, "songs:write")).toThrow("Missing required scope: songs:write.");
    expect(requireOrganizationId(actor)).toBe("org-1");
    expect(() => requireSameOrganization(actor, "org-2")).toThrow(DomainError);
  });

  it("requires an active organization when none is set", () => {
    const actor = createActorContext({ ...base, organizationId: null });
    expect(() => requireOrganizationId(actor)).toThrow("An active organization is required.");
  });

  it("blocks operations during impersonation", () => {
    const actor = createActorContext({ ...base, impersonatorId: "admin-1" });
    expect(isImpersonating(actor)).toBe(true);
    expect(() => requireNotImpersonating(actor)).toThrow(DomainError);
  });
});
