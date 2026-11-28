export type ApiV1ErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "SCOPE_REQUIRED"
  | "TENANT_REQUIRED"
  | "TENANT_MISMATCH"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "CONFLICT"
  | "EXPIRED"
  | "RATE_LIMITED"
  | "IMPERSONATION_ACTIVE"
  | "INTERNAL";

export type ApiV1ErrorBody = {
  error: {
    code: ApiV1ErrorCode | string;
    message: string;
    details?: unknown;
    requestId?: string;
  };
};

export type ApiV1SuccessEnvelope<T> = {
  data: T;
  meta?: Record<string, unknown>;
};

export class ApiV1Error extends Error {
  readonly code: ApiV1ErrorCode | string;
  readonly status: number;
  readonly requestId?: string;
  readonly details?: unknown;

  constructor(params: {
    code: ApiV1ErrorCode | string;
    message: string;
    status: number;
    requestId?: string;
    details?: unknown;
  }) {
    super(params.message);
    this.name = "ApiV1Error";
    this.code = params.code;
    this.status = params.status;
    this.requestId = params.requestId;
    this.details = params.details;
  }
}

export type ApiV1RequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  fetchImpl?: typeof fetch;
};

/**
 * Cliente HTTP tipado para `/api/v1/*` com `credentials: "include"` e
 * normalização do envelope `{ data, meta? }` / `{ error: { code, message } }`.
 */
export async function apiV1Request<T>(
  path: string,
  options: ApiV1RequestOptions = {},
): Promise<ApiV1SuccessEnvelope<T>> {
  const { body, headers, fetchImpl = fetch, ...rest } = options;
  const normalizedPath = path.startsWith("/api/v1")
    ? path
    : `/api/v1${path.startsWith("/") ? path : `/${path}`}`;

  const requestHeaders = new Headers(headers);
  if (body !== undefined && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }

  const response = await fetchImpl(normalizedPath, {
    ...rest,
    credentials: "include",
    headers: requestHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errBody = payload as Partial<ApiV1ErrorBody> | null;
    const err = errBody?.error;
    throw new ApiV1Error({
      code: err?.code ?? (response.status === 401 ? "UNAUTHENTICATED" : response.status === 403 ? "FORBIDDEN" : "INTERNAL"),
      message:
        err?.message ??
        "Não foi possível concluir a operação agora. Tente novamente.",
      status: response.status,
      requestId: err?.requestId ?? response.headers.get("X-Request-Id") ?? undefined,
      details: err?.details,
    });
  }

  return (payload as ApiV1SuccessEnvelope<T>) ?? { data: undefined as T };
}

export function getApiV1ErrorMessage(
  error: unknown,
  fallback = "Não foi possível concluir a operação agora.",
): string {
  if (error instanceof ApiV1Error) {
    switch (error.code) {
      case "EXPIRED":
        return "Este link ou convite expirou. Solicite um novo à liderança.";
      case "FORBIDDEN":
        return "Você não tem permissão para realizar esta ação.";
      case "UNAUTHENTICATED":
        return "Sua sessão expirou. Entre novamente para continuar.";
      case "RATE_LIMITED":
        return "Muitas tentativas seguidas. Aguarde alguns instantes.";
      default:
        return error.message || fallback;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
