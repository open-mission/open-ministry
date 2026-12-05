import { afterEach, describe, expect, it } from "bun:test";

import { checkBrevoSendAccess } from "@/lib/email/brevo-health";

const realFetch = globalThis.fetch;

function withFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  }) as typeof fetch;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("checkBrevoSendAccess", () => {
  it("considera saudável quando o Brevo aceita a chave e só reclama do payload", async () => {
    let body: unknown = null;
    withFetch((url, init) => {
      expect(url).toBe("https://api.brevo.com/v3/smtp/email");
      body = init?.body;
      return json({ code: "missing_parameter", message: "sender is missing" }, 400);
    });

    const result = await checkBrevoSendAccess("chave-transacional");

    expect(result.ok).toBe(true);
    expect(body).toBe("{}");
  });

  it("repassa a mensagem do Brevo quando a chave não tem permissão", async () => {
    withFetch(() =>
      json(
        { message: 'api key is not authorized for resource "smtp"', code: "permission_denied" },
        403,
      ),
    );

    const result = await checkBrevoSendAccess("chave-sem-permissao");

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("esperava falha");
    expect(result.status).toBe(403);
    expect(result.error).toContain("not authorized");
  });

  it("trata 401 como chave inválida", async () => {
    withFetch(() => json({ message: "Key not found" }, 401));
    const result = await checkBrevoSendAccess("chave-invalida");
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("esperava falha");
    expect(result.status).toBe(401);
  });

  it("trata 5xx e falha de rede como indisponibilidade", async () => {
    withFetch(() => json({ message: "upstream" }, 503));
    const server = await checkBrevoSendAccess("chave");
    expect(server.ok).toBe(false);
    if (server.ok) throw new Error("esperava falha");
    expect(server.status).toBe(503);

    withFetch(() => {
      throw new Error("ECONNRESET");
    });
    const network = await checkBrevoSendAccess("chave");
    expect(network.ok).toBe(false);
    if (network.ok) throw new Error("esperava falha");
    expect(network.status).toBeNull();
  });
});
