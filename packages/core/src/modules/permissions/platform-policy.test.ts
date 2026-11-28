import { describe, expect, it } from "bun:test";
import {
  API_SCOPES,
  canImpersonate,
  canUsePlatformStatement,
  requiredScopeForAction,
  scopesForChurchRole,
} from "./platform-policy";

describe("platform statements", () => {
  it("grants every statement to super admins only", () => {
    expect(canUsePlatformStatement("super_admin", "read-audit")).toBe(true);
    expect(canUsePlatformStatement("admin", "read-audit")).toBe(false);
    expect(canUsePlatformStatement("user", "access")).toBe(false);
  });

  it("lets the platform admin role impersonate but not manage the platform", () => {
    expect(canImpersonate("admin")).toBe(true);
    expect(canUsePlatformStatement("admin", "manage-plans")).toBe(false);
  });
});

describe("API scopes", () => {
  it("maps reads and writes to explicit module scopes", () => {
    expect(requiredScopeForAction("music", "read")).toBe("music:read");
    expect(requiredScopeForAction("music", "createSong")).toBe("music:write");
    expect(API_SCOPES).toContain("platform:admin");
  });

  it("gives church scopes to owners/admins, never platform scopes, and read-only scopes to members", () => {
    expect(scopesForChurchRole("owner")).toEqual(API_SCOPES.filter((scope) => scope !== "platform:admin"));
    const memberScopes = scopesForChurchRole("member");
    expect(memberScopes).toContain("music:read");
    expect(memberScopes).not.toContain("platform:admin");
  });
});
