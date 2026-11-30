import { DomainError, isDomainError } from "@openministry/core";
import type { Context } from "hono";
import { ZodError } from "zod";
import { errorResponse } from "../http/envelope";
import { statusForDomainCode } from "../http/error-map";
import type { ApiEnv } from "../types";

type ErrorWithStatus = { status?: number; message?: string };

export function handleApiError(error: unknown, c: Context<ApiEnv>): Response {
  const requestId = c.get("requestId") ?? crypto.randomUUID();
  let status = 500;
  let code = "INTERNAL";
  let message = "Unexpected internal error.";
  let details: Record<string, unknown> | undefined;

  if (isDomainError(error)) {
    const domainError = error as DomainError;
    status = statusForDomainCode(domainError.code);
    code = domainError.code;
    message = domainError.message;
    details = domainError.details;
  } else if (error instanceof ZodError) {
    status = 400;
    code = "VALIDATION_ERROR";
    message = "Request validation failed.";
    details = { issues: error.issues.map((issue) => ({ path: issue.path, message: issue.message })) };
  } else {
    const candidate = error as ErrorWithStatus;
    if (typeof candidate?.status === "number" && candidate.status >= 400 && candidate.status < 600) {
      status = candidate.status;
      code = status === 400 ? "VALIDATION_ERROR" : status === 401 ? "UNAUTHENTICATED" : status === 403 ? "FORBIDDEN" : status === 404 ? "NOT_FOUND" : "INTERNAL";
      if (status < 500) message = candidate.message ?? message;
    }
  }

  if (status >= 500) {
    console.error(`[api] ${code} requestId=${requestId}`, error);
  }
  if (status === 429) {
    c.header("Cache-Control", "no-store");
    const retryAfter = details?.retryAfterSeconds;
    if (typeof retryAfter === "number" && Number.isFinite(retryAfter) && retryAfter > 0) {
      c.header("Retry-After", String(Math.ceil(retryAfter)));
    }
  }
  return c.json(errorResponse(code, message, requestId, details), status as 400);
}
