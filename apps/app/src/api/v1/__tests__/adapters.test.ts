import { describe, expect, it } from "bun:test";

import { maskPlain, readSessionToken, sharedFallbackLimiter, toChurchRole } from "../helpers";

describe("Next adapter security helpers (#5/#6/#9)", () => {
  it("reads the Better Auth session token from cookies only", () => {
    expect(
      readSessionToken("foo=bar; better-auth.session_token=abc%2D123; other=1"),
    ).toBe("abc-123");
    expect(readSessionToken("foo=bar")).toBeNull();
    expect(readSessionToken(null)).toBeNull();
  });

  it("maps only real owner/admin membership roles", () => {
    expect(toChurchRole("owner")).toBe("owner");
    expect(toChurchRole("admin")).toBe("admin");
    expect(toChurchRole("super_admin")).toBe("member");
    expect(toChurchRole(null)).toBe("member");
  });

  it("never returns webhook secrets in clear text", () => {
    expect(maskPlain("super-secret-webhook")).toBe("••••hook");
    expect(maskPlain("abc")).toBe("••••");
    expect(maskPlain("super-secret-webhook")).not.toContain("super-secret");
  });

  it("shares the rate-limit store across independently created deps", async () => {
    const key = `test-shared-${crypto.randomUUID()}`;
    const one = await sharedFallbackLimiter.check(key, 2, 60);
    const two = await sharedFallbackLimiter.check(key, 2, 60);
    const three = await sharedFallbackLimiter.check(key, 2, 60);
    expect(one.allowed).toBe(true);
    expect(two.allowed).toBe(true);
    expect(three.allowed).toBe(false);
  });
});
