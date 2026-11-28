import type { PageMeta } from "./pagination";

export interface SuccessEnvelope<T> {
  readonly data: T;
  readonly meta?: PageMeta;
}

export interface ErrorEnvelope {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly details?: Record<string, unknown>;
    readonly requestId: string;
  };
}

export const success = <T>(data: T, meta?: PageMeta): SuccessEnvelope<T> =>
  meta ? { data, meta } : { data };

export const failure = (
  code: string,
  message: string,
  requestId: string,
  details?: Record<string, unknown>,
): ErrorEnvelope => ({
  error: { code, message, ...(details ? { details } : {}), requestId },
});
