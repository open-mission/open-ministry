import "server-only";

import { createApiApp } from "@openministry/api";
import { headers } from "next/headers";
import { cache } from "react";

import { createV1Context } from "@/api/v1/deps";
import { getTrustedOrigins } from "@/lib/auth";

export class ApiV1Error extends Error {
  code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = "ApiV1Error";
    this.code = code;
  }
}

async function buildRouter(request: Request) {
  const { deps, identity } = await createV1Context(request);
  return createApiApp(deps, {
    resolver: { async resolve() { return identity; } },
    allowedOrigins: getTrustedOrigins(),
    basePath: "/api/v1",
    hidePlatformRoutes: true,
  });
}

// React scopes this to a single server render. Every endpoint still runs
// its own authorization middleware. Mutations always build a fresh context.
const readRouter = cache(async () => {
  const incoming = await headers();
  return buildRouter(new Request("http://internal/api/v1", {
    headers: { cookie: incoming.get("cookie") ?? "" },
  }));
});

/**
 * Chama a API v1 em processo a partir de um Server Component.
 *
 * Usa o mesmo roteador, middlewares de escopo e validação do endpoint HTTP
 * (`/api/v1`), mas sem sair pela rede: a identidade vem do cookie da própria
 * requisição. É o caminho para tirar telas das server actions sem duplicar a
 * camada de dados.
 */
export async function apiV1Server<T>(
  path: string,
  init?: { method?: string; json?: unknown },
): Promise<T> {
  const incoming = await headers();
  const request = new Request(`http://internal/api/v1${path}`, {
    method: init?.method ?? "GET",
    headers: {
      cookie: incoming.get("cookie") ?? "",
      ...(init?.json === undefined
        ? {}
        : { "content-type": "application/json" }),
    },
    body: init?.json === undefined ? undefined : JSON.stringify(init.json),
  });

  const app = request.method === "GET" ? await readRouter() : await buildRouter(request);
  const response = await app.request(request);
  const payload = (await response.json().catch(() => null)) as
    | { data?: T; error?: { message?: string; code?: string } }
    | null;

  if (!response.ok) {
    throw new ApiV1Error(
      payload?.error?.message ?? "Não foi possível carregar as configurações.",
      payload?.error?.code,
    );
  }

  return payload?.data as T;
}
