import { describe, expect, it } from "bun:test";

import {
  escapeLikePattern,
  isActiveBan,
  isValidExternalId,
  isPublicShareValid,
  sanitizePublicItem,
  isBootstrapTargetEmail,
  maskPlain,
  maskStoredSecret,
  sharedFallbackLimiter,
  toChurchRole,
  selectClaimedMembership,
} from "../helpers";

describe("Next adapter security helpers", () => {
  it("maps only real owner/admin membership roles", () => {
    expect(toChurchRole("owner")).toBe("owner");
    expect(toChurchRole("admin")).toBe("admin");
    expect(toChurchRole("super_admin")).toBe("member");
    expect(toChurchRole(null)).toBe("member");
  });

  it("flags bootstrap super admins by email even when the DB role is not persisted", () => {
    const previous = process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    process.env.PLATFORM_SUPER_ADMIN_EMAILS = "Owner@Church.test, other@church.test";
    try {
      expect(isBootstrapTargetEmail("owner@church.test")).toBe(true);
      expect(isBootstrapTargetEmail("OWNER@church.test")).toBe(true);
      expect(isBootstrapTargetEmail("member@church.test")).toBe(false);
      expect(isBootstrapTargetEmail(null)).toBe(false);
    } finally {
      if (previous === undefined) delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
      else process.env.PLATFORM_SUPER_ADMIN_EMAILS = previous;
    }
  });

  it("never returns webhook secrets in clear text", () => {
    expect(maskPlain("super-secret-webhook")).toBe("••••hook");
    expect(maskPlain("abc")).toBe("••••");
    expect(maskPlain("super-secret-webhook")).not.toContain("super-secret");
  });

  it("hides the ciphertext tail when decryption fails", () => {
    expect(maskStoredSecret("encrypted:ciphertext:tail", () => null)).toBe("••••");
    expect(maskStoredSecret(null, () => "plain")).toBe("••••");
    expect(maskStoredSecret("cipher", () => "super-secret-webhook")).toBe("••••hook");
    expect(maskStoredSecret("cipher", () => "abc")).toBe("••••");
  });

  it("escapes LIKE wildcards in people search", () => {
    expect(escapeLikePattern("100%_\\x")).toBe("100\\%\\_\\\\x");
    expect(escapeLikePattern("maria")).toBe("maria");
  });

  it("rejects URLs as external song ids (SSRF guard)", () => {
    expect(isValidExternalId("abc-123")).toBe(true);
    expect(isValidExternalId("https://evil.test/x")).toBe(false);
    expect(isValidExternalId("../etc/passwd")).toBe(false);
  });

  it("fails closed on shares without a timestamp and strips internal notes", () => {
    const now = new Date("2026-12-10T00:00:00.000Z");
    expect(isPublicShareValid(null, now)).toBe(false);
    expect(isPublicShareValid(new Date("2025-01-01T00:00:00.000Z"), now)).toBe(false);
    expect(isPublicShareValid(new Date("2026-12-01T00:00:00.000Z"), now)).toBe(true);
    expect(sanitizePublicItem({ title: "Musica", description: "nota de palco" }).description).toBeNull();
  });

  it("rejects active bans and accepts only expired ones", () => {
    const now = new Date("2026-11-28T12:00:00.000Z");
    expect(isActiveBan(true, null, now)).toBe(true);
    expect(isActiveBan(true, new Date("2026-12-01T00:00:00.000Z"), now)).toBe(true);
    expect(isActiveBan(true, new Date("2026-11-27T00:00:00.000Z"), now)).toBe(false);
    expect(isActiveBan(false, new Date("2026-12-01T00:00:00.000Z"), now)).toBe(false);
  });

  it("never falls back from a revoked org claim to another membership", () => {
    const memberships = [{ organizationId: "org-A" }, { organizationId: "org-B" }];
    expect(selectClaimedMembership(memberships, "org-B")?.organizationId).toBe("org-B");
    expect(selectClaimedMembership(memberships, "org-revoked")).toBeUndefined();
    expect(selectClaimedMembership([memberships[0]], null)?.organizationId).toBe("org-A");
    expect(selectClaimedMembership(memberships, null)).toBeUndefined();
  });

  it("wires ban and org-claim guards into the Bearer adapter", async () => {
    const source = await Bun.file(new URL("../adapters/bearer.ts", import.meta.url)).text();
    expect(source).toContain('algorithms: ["EdDSA", "ES256", "RS256"]');
    expect(source).toContain('requiredClaims: ["exp", "sub"]');
    expect(source).toContain("isActiveBan(");
    expect(source).toContain("selectClaimedMembership(");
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
