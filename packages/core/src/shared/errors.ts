export const DOMAIN_ERROR_CODES = [
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "SCOPE_REQUIRED",
  "TENANT_REQUIRED",
  "TENANT_MISMATCH",
  "NOT_FOUND",
  "VALIDATION_ERROR",
  "CONFLICT",
  "EXPIRED",
  "RATE_LIMITED",
  "IMPERSONATION_ACTIVE",
  "INTERNAL",
] as const;

export type DomainErrorCode = (typeof DOMAIN_ERROR_CODES)[number];

export type ErrorDetails = Record<string, unknown>;

/**
 * Framework-agnostic domain failure. The HTTP layer maps `code` to a status;
 * business rules never need to know about HTTP, Next.js or Hono.
 */
export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly details?: ErrorDetails;

  constructor(code: DomainErrorCode, message: string, details?: ErrorDetails) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    this.details = details;
  }
}

export const unauthenticatedError = (message = "Authentication required."): DomainError =>
  new DomainError("UNAUTHENTICATED", message);

export const forbiddenError = (message = "You do not have access to this resource."): DomainError =>
  new DomainError("FORBIDDEN", message);

export const scopeRequiredError = (scope: string): DomainError =>
  new DomainError("SCOPE_REQUIRED", `Missing required scope: ${scope}.`, { scope });

export const tenantRequiredError = (): DomainError =>
  new DomainError("TENANT_REQUIRED", "An active organization is required.");

export const tenantMismatchError = (): DomainError =>
  new DomainError("TENANT_MISMATCH", "Resource does not belong to the active organization.");

export const notFoundError = (resource: string): DomainError =>
  new DomainError("NOT_FOUND", `${resource} not found.`, { resource });

export const validationError = (message: string, details?: ErrorDetails): DomainError =>
  new DomainError("VALIDATION_ERROR", message, details);

export const conflictError = (message: string, details?: ErrorDetails): DomainError =>
  new DomainError("CONFLICT", message, details);

export const expiredError = (resource: string): DomainError =>
  new DomainError("EXPIRED", `${resource} has expired.`, { resource });

export const rateLimitedError = (retryAfterSeconds: number): DomainError =>
  new DomainError("RATE_LIMITED", "Too many requests.", { retryAfterSeconds });

export const impersonationActiveError = (): DomainError =>
  new DomainError("IMPERSONATION_ACTIVE", "Operation is not allowed while impersonating a user.");

export const internalError = (message = "Unexpected internal error."): DomainError =>
  new DomainError("INTERNAL", message);

export const isDomainError = (error: unknown): error is DomainError =>
  error instanceof DomainError;
