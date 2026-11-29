import { failure, success, type PageMeta } from "@openministry/core";

export const ok = <T>(data: T, meta?: PageMeta) => success(data, meta);

export const errorResponse = (
  code: string,
  message: string,
  requestId: string,
  details?: Record<string, unknown>,
) => failure(code, message, requestId, details);
