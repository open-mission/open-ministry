import type { DomainErrorCode } from "@openministry/core";

const STATUS_BY_CODE: Record<DomainErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  SCOPE_REQUIRED: 403,
  TENANT_REQUIRED: 409,
  TENANT_MISMATCH: 403,
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  CONFLICT: 409,
  EXPIRED: 410,
  RATE_LIMITED: 429,
  IMPERSONATION_ACTIVE: 403,
  INTERNAL: 500,
};

export const statusForDomainCode = (code: string): number =>
  STATUS_BY_CODE[code as DomainErrorCode] ?? 500;
