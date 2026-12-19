import { describe, expect, it } from "bun:test";
import { createLocalJWKSet, exportJWK, generateKeyPair, jwtVerify, SignJWT } from "jose";

import {
  buildJwtClaimsPayload,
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
  toLocalJwksKeys,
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
    expect(source).toContain("toLocalJwksKeys(");
  });

  it("computes plan item order in the insert and validates independent references in parallel", async () => {
    const source = await Bun.file(new URL("../adapters/drizzle/plans.ts", import.meta.url)).text();
    const createItem = source.slice(source.indexOf("async createItem"), source.indexOf("async updateItem"));

    expect(createItem).toContain("await assertPlanRefs(organizationId, input.personId, input.songId)");
    expect(createItem).toContain("coalesce((select max(");
    expect(createItem).toContain(".returning()");
    expect(createItem).not.toContain(".select({ order: schema.eventPlanItem.order })");
    expect(source).toContain("const [personRows, songRows] = await Promise.all([");
    expect(source).toContain("eq(schema.person.organizationId, organizationId)");
    expect(source).toContain("eq(schema.song.organizationId, organizationId)");
  });

  it("hydrates JWKS rows with row.id as kid and verifies Better Auth JWTs", async () => {
    const { publicKey, privateKey } = await generateKeyPair("EdDSA");
    const jwkWithoutKid = await exportJWK(publicKey);
    delete jwkWithoutKid.kid;

    const now = new Date("2026-11-30T12:00:00.000Z");
    const keys = toLocalJwksKeys(
      [
        {
          id: "jwk-expired",
          publicKey: JSON.stringify(jwkWithoutKid),
          expiresAt: new Date("2026-11-30T11:59:00.000Z"),
        },
        {
          id: "jwk-active",
          publicKey: JSON.stringify(jwkWithoutKid),
          alg: "EdDSA",
          expiresAt: null,
        },
      ],
      now,
    );
    expect(keys).toHaveLength(1);
    expect(keys[0]?.kid).toBe("jwk-active");

    const token = await new SignJWT({
      org_id: "org-1",
      scopes: ["people:read"],
    })
      .setProtectedHeader({ alg: "EdDSA", kid: "jwk-active" })
      .setSubject("user-1")
      .setAudience("openministry")
      .setExpirationTime("15m")
      .sign(privateKey);

    const verified = await jwtVerify(token, createLocalJWKSet({ keys }), {
      audience: "openministry",
      algorithms: ["EdDSA", "ES256", "RS256"],
      requiredClaims: ["exp", "sub"],
    });
    expect(verified.payload.sub).toBe("user-1");
    expect(verified.payload.org_id).toBe("org-1");
    expect(verified.payload.scopes).toEqual(["people:read"]);
  });

  it("builds least-privilege JWT claims and scopes for church roles without platform escalation", () => {
    const ownerClaims = buildJwtClaimsPayload({
      user: { email: "owner@church.test", name: "Owner" },
      activeOrganizationId: "org-1",
      memberships: [{ organizationId: "org-1", role: "owner" }],
    });
    expect(ownerClaims.org_id).toBe("org-1");
    expect(ownerClaims.scopes).toContain("people:read");
    expect(ownerClaims.scopes).toContain("people:write");
    expect(ownerClaims.scopes).not.toContain("platform:admin");

    const memberClaims = buildJwtClaimsPayload({
      user: { email: "member@church.test", name: "Member" },
      activeOrganizationId: "org-1",
      memberships: [{ organizationId: "org-1", role: "member" }],
    });
    expect(memberClaims.scopes).toContain("people:read");
    expect(memberClaims.scopes).not.toContain("people:write");
    expect(memberClaims.scopes).not.toContain("platform:admin");

    const revokedClaims = buildJwtClaimsPayload({
      user: { email: "owner@church.test", name: "Owner" },
      activeOrganizationId: "org-revoked",
      memberships: [{ organizationId: "org-1", role: "owner" }],
    });
    expect(revokedClaims.org_id).toBeNull();
    expect(revokedClaims.scopes).toEqual([]);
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
