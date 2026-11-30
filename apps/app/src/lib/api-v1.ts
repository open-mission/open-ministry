/**
 * Cliente fino da API v1 para componentes client.
 *
 * Roda no browser e usa o cookie de sessão do app, então funciona com as
 * mesmas permissões das telas. Concentra o tratamento do envelope
 * `{ data }` / `{ error }` para que nenhuma tela precise repetir isso.
 */
export class ApiV1RequestError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiV1RequestError";
    this.status = status;
    this.code = code;
  }
}

export async function apiV1<T>(
  path: string,
  init?: RequestInit & { json?: unknown },
): Promise<T> {
  const { json, headers, ...rest } = init ?? {};

  const response = await fetch(`/api/v1${path}`, {
    ...rest,
    headers: {
      ...(json === undefined ? {} : { "content-type": "application/json" }),
      ...(headers ?? {}),
    },
    body: json === undefined ? rest.body : JSON.stringify(json),
  });

  const payload = (await response.json().catch(() => null)) as
    | { data?: T; error?: { message?: string; code?: string } }
    | null;

  if (!response.ok) {
    throw new ApiV1RequestError(
      payload?.error?.message ?? "Não foi possível concluir a ação.",
      response.status,
      payload?.error?.code,
    );
  }

  return payload?.data as T;
}