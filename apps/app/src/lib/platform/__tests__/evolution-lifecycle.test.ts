import { afterEach, beforeEach, describe, expect, it } from "bun:test";

const originalFetch = globalThis.fetch;
type FetchCall = { url: string; init?: RequestInit };
let calls: FetchCall[] = [];
let responder: (url: string, init?: RequestInit) => Promise<Response>;

globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  calls.push({ url, init });
  return responder(url, init);
}) as typeof fetch;

function installFetchMock() {
  globalThis.fetch = (async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    calls.push({ url, init });
    return responder(url, init);
  }) as typeof fetch;
}

beforeEach(() => {
  calls = [];
  installFetchMock();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const {
  parseEvolutionApiUrl,
  checkEvolutionPlatformHealth,
  createEvolutionInstance,
  listEvolutionInstances,
  connectEvolutionInstance,
  getEvolutionInstanceQr,
  getEvolutionInstanceStatus,
  disconnectEvolutionInstance,
  deleteEvolutionInstance,
} = await import("@/lib/evolution-api");

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const BASE = {
  apiUrl: "https://evo.example.com/",
  globalApiKey: "global-secret",
  instanceName: "igreja-1",
};

describe("parseEvolutionApiUrl", () => {
  it("aceita http/https e remove barras", () => {
    expect(parseEvolutionApiUrl("https://evo.example.com/")).toBe(
      "https://evo.example.com",
    );
    // hosts internos são bloqueados por definição (SSRF)
    expect(parseEvolutionApiUrl("http://localhost:8080")).toBeNull();
    expect(parseEvolutionApiUrl("http://127.0.0.1:8080")).toBeNull();
    expect(parseEvolutionApiUrl("http://169.254.169.254/latest/meta-data")).toBeNull();
    expect(parseEvolutionApiUrl("http://10.0.0.5")).toBeNull();
    expect(parseEvolutionApiUrl("https://user:pass@evo.example.com")).toBeNull();
  });

  it("exige https em produção", () => {
    const original = process.env.NODE_ENV;
    try {
      Object.defineProperty(process.env, "NODE_ENV", {
        value: "production",
        configurable: true,
        writable: true,
      });
      expect(parseEvolutionApiUrl("http://evo.example.com")).toBeNull();
      expect(parseEvolutionApiUrl("https://evo.example.com")).toBe(
        "https://evo.example.com",
      );
    } finally {
      Object.defineProperty(process.env, "NODE_ENV", {
        value: original,
        configurable: true,
        writable: true,
      });
    }
  });

  it("rejeita protocolos e valores inválidos", () => {
    expect(parseEvolutionApiUrl("javascript:alert(1)")).toBeNull();
    expect(parseEvolutionApiUrl("ftp://evo.example.com")).toBeNull();
    expect(parseEvolutionApiUrl("not a url")).toBeNull();
  });
});

describe("ciclo de vida Evolution Go", () => {
  it("checa saúde e conta instâncias", async () => {
    responder = async () => json({ data: [{ name: "a" }, { name: "b" }] });
    const result = await checkEvolutionPlatformHealth(BASE);
    expect(result.ok).toBe(true);
    expect(result.instanceCount).toBe(2);
    expect(result.latencyMs).not.toBeNull();
    expect(calls[0].url).toBe("https://evo.example.com/instance/all");
  });

  it("health reporta erro legível sem vazar segredos", async () => {
    responder = async () => json({}, 401);
    const result = await checkEvolutionPlatformHealth(BASE);
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain("global-secret");
    expect(result.status).toBe("http_401");
  });

  it("cria instância no formato Evolution Go e extrai token", async () => {
    responder = async () => json({ token: "instance-token" });
    const result = await createEvolutionInstance({
      ...BASE,
      webhookUrl: "https://app.test/api/webhooks/evolution?token=abc",
    });
    expect(result.ok).toBe(true);
    expect(result.instanceToken).toBe("instance-token");
    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers.apikey).toBe("global-secret");
    const body = JSON.parse(String(calls[0].init?.body)) as Record<string, unknown>;
    expect(body.name).toBe("igreja-1");
    expect(body.token).toBeTruthy();
    expect(body.webhook).toBe("https://app.test/api/webhooks/evolution?token=abc");
    expect(body.webhookEvents).toEqual(["MESSAGE", "CONNECTION"]);
    expect(body).not.toHaveProperty("instanceName");
  });

  it("lista instâncias com a chave global para adoção", async () => {
    responder = async () => json({ data: [{ name: "om-igreja-pcm-316069", token: "token-adotado" }] });
    const result = await listEvolutionInstances({ apiUrl: BASE.apiUrl, globalApiKey: "global-secret" });
    expect(result.ok).toBe(true);
    expect(result.instances).toEqual([{ id: undefined, name: "om-igreja-pcm-316069", token: "token-adotado" }]);
    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers.apikey).toBe("global-secret");
    expect(calls[0].url).toBe("https://evo.example.com/instance/all");
  });

  it("usa o token gerado quando a criação não devolve um", async () => {
    responder = async () => json({ message: "success" });
    const result = await createEvolutionInstance({
      ...BASE,
      webhookUrl: "https://app.test/hook",
    });
    expect(result.ok).toBe(true);
    expect(result.instanceToken).toBeTruthy();
    expect(result.instanceToken).not.toBe("global-secret");
  });

  it("conecta com o token da instância, sem header instanceId e com eventos do evolution-go", async () => {
    responder = async () =>
      json({ data: { qrcode: "data:image/png;base64,CONNECTQR", code: "2@raw-ref" } });
    const result = await connectEvolutionInstance({
      ...BASE,
      instanceToken: "instance-token",
      webhookUrl: "https://app.test/hook",
    });
    expect(result.ok).toBe(true);
    expect(result.qrCode).toBe("data:image/png;base64,CONNECTQR");
    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers.apikey).toBe("instance-token");
    expect(headers.instanceId).toBeUndefined();
    const body = JSON.parse(String(calls[0].init?.body)) as Record<string, unknown>;
    expect(body.webhookUrl).toBe("https://app.test/hook");
    expect(body.subscribe).toEqual(["MESSAGE", "CONNECTION"]);
  });

  it("busca o QR Code em /instance/qr priorizando qrcode antes de code", async () => {
    responder = async (url) =>
      url.endsWith("/instance/qr")
        ? json({ data: { qrcode: "data:image/png;base64,QRBASE64", code: "2@abc" } })
        : json({ message: "success", data: { connected: true } });

    const connected = await connectEvolutionInstance({
      ...BASE,
      instanceToken: "instance-token",
      webhookUrl: "https://app.test/hook",
    });
    expect(connected.ok).toBe(true);
    expect(connected.qrCode).toBeUndefined();

    const qr = await getEvolutionInstanceQr({
      apiUrl: BASE.apiUrl,
      instanceToken: "instance-token",
    });
    expect(qr.ok).toBe(true);
    expect(qr.qrCode).toBe("data:image/png;base64,QRBASE64");
    const headers = calls[1].init?.headers as Record<string, string>;
    expect(headers.apikey).toBe("instance-token");
  });

  it("propaga passkeyStage e passkeyOpenUrl seguro sem retornar erro", async () => {
    responder = async () =>
      json({
        message: "success",
        data: {
          passkeyStage: "waiting_browser",
          passkeyOpenUrl: "https://web.whatsapp.com/passkey-login?session=123",
        },
      });

    const result = await getEvolutionInstanceQr({
      apiUrl: BASE.apiUrl,
      instanceToken: "instance-token",
      retryDelaysMs: [0],
    });

    expect(result.ok).toBe(true);
    expect(result.error).toBeUndefined();
    expect(result.passkeyStage).toBe("waiting_browser");
    expect(result.passkeyOpenUrl).toBe(
      "https://web.whatsapp.com/passkey-login?session=123",
    );

    responder = async () =>
      json({
        data: {
          passkeyStage: "waiting_browser",
          passkeyOpenUrl: "javascript:alert(1)",
        },
      });
    const blockedUrl = await getEvolutionInstanceQr({
      apiUrl: BASE.apiUrl,
      instanceToken: "instance-token",
      retryDelaysMs: [0],
    });
    expect(blockedUrl.ok).toBe(true);
    expect(blockedUrl.passkeyStage).toBe("waiting_browser");
    expect(blockedUrl.passkeyOpenUrl).toBeUndefined();
  });

  it("tenta novamente até a Evolution publicar o QR Code", async () => {
    let attempt = 0;
    responder = async () => {
      attempt += 1;
      return attempt === 1
        ? json({ message: "success", data: {} })
        : json({ message: "success", data: { qrcode: "data:image/png;base64,QRBASE64", code: "2@abc" } });
    };

    const result = await getEvolutionInstanceQr({
      apiUrl: BASE.apiUrl,
      instanceToken: "instance-token",
      retryDelaysMs: [0, 0],
    });

    expect(result.ok).toBe(true);
    expect(result.qrCode).toBe("data:image/png;base64,QRBASE64");
    expect(attempt).toBe(2);
  });

  it("devolve a mensagem da Evolution quando o QR não está pronto", async () => {
    responder = async () =>
      json({ error: "no QR code available. Please wait a moment and try again" }, 400);

    const result = await getEvolutionInstanceQr({
      apiUrl: BASE.apiUrl,
      instanceToken: "instance-token",
      retryDelaysMs: [0, 0],
    });

    expect(result.ok).toBe(false);
    expect(result.error).toContain("no QR code available");
  });

  it("retorna status conectado com telefone", async () => {
    responder = async () =>
      json({ data: { Connected: true, state: "open", jid: "5511999999999@s.whatsapp.net", name: "Igreja PCM" } });
    const result = await getEvolutionInstanceStatus({
      ...BASE,
      instanceToken: "instance-token",
    });
    expect(result.connected).toBe(true);
    expect(result.phone).toBe("5511999999999@s.whatsapp.net");
    expect(result.profileName).toBe("Igreja PCM");
  });

  it("desconecta via DELETE /instance/logout e exclui instância", async () => {
    responder = async () => json({ ok: true });
    const disconnected = await disconnectEvolutionInstance({
      ...BASE,
      instanceToken: "instance-token",
    });
    const deleted = await deleteEvolutionInstance({
      ...BASE,
      instanceToken: "instance-token",
    });
    expect(disconnected.ok).toBe(true);
    expect(deleted.ok).toBe(true);
    expect(calls[0].url).toContain("/instance/logout");
    expect(calls[0].init?.method).toBe("DELETE");
    expect(calls[0].init?.body).toBeUndefined();
    expect(calls[1].url).toContain("/instance/delete/igreja-1");
    expect(calls[1].init?.method).toBe("DELETE");
  });
});
