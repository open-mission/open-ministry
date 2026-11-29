import { describe, expect, it } from "bun:test";
import {
  DOMAIN_ERROR_CODES,
  DomainError,
  expiredError,
  forbiddenError,
  isDomainError,
  rateLimitedError,
  scopeRequiredError,
  unauthenticatedError,
  validationError,
} from "./errors";

describe("DomainError", () => {
  it("carries a stable machine code, message and details", () => {
    const error = validationError("Invalid page.", { field: "page" });
    expect(error).toBeInstanceOf(DomainError);
    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.details).toEqual({ field: "page" });
    expect(isDomainError(error)).toBe(true);
    expect(isDomainError(new Error("plain"))).toBe(false);
  });

  it("uses framework-neutral codes only", () => {
    expect(DOMAIN_ERROR_CODES).toContain("TENANT_MISMATCH");
    expect(DOMAIN_ERROR_CODES).not.toContain("HTTP_403");
  });

  it("builds semantic errors with useful context", () => {
    expect(unauthenticatedError().code).toBe("UNAUTHENTICATED");
    expect(forbiddenError().code).toBe("FORBIDDEN");
    expect(scopeRequiredError("platform:admin").details).toEqual({ scope: "platform:admin" });
    expect(expiredError("Invitation").message).toBe("Invitation has expired.");
    expect(rateLimitedError(12).details).toEqual({ retryAfterSeconds: 12 });
  });
});
