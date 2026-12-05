import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

const originalFetch = globalThis.fetch;
type FetchCall = { url: string; init?: RequestInit };
let calls: FetchCall[] = [];
let responder: (url: string, init?: RequestInit) => Promise<Response>;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  calls = [];
  responder = async () => json({});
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
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

// Outras suítes rodam no mesmo processo e mockam `@/lib/evolution-api`
// globalmente; o override alcança também o módulo de implementação já
// carregado pelo barrel. O sufixo de query força uma instância nova fora do
// cache/mocks do Bun. `mock.restore()` mantém o restante do processo limpo.
mock.restore();
mock.module("server-only", () => ({}));

// Importa os módulos de implementação direto, fora do barrel mockado.
const messagingSpec = "@/lib/evolution/messaging?isolation=1";
const webhookSpec = "@/lib/evolution/webhook?isolation=1";
const messaging = (await import(messagingSpec)) as typeof import("@/lib/evolution/messaging");
const webhook = (await import(webhookSpec)) as typeof import("@/lib/evolution/webhook");
const { resolveEvolutionInstanceToken, sendEvolutionTextMessage, checkEvolutionConnection } =
  messaging;
const { configureEvolutionWebhook } = webhook;

const unsafeUrls = [
  "http://169.254.169.254/latest/meta-data",
  "http://127.0.0.1:8080",
  "http://localhost:3001",
  "http://10.0.0.5",
  "http://[::1]:8080",
  "http://[64:ff9b::a9fe:a9fe]",
  "http://[2002:a9fe:a9fe::1]",
];

describe("envio de mensagens não escapa do guard de URL", () => {
  for (const apiUrl of unsafeUrls) {
    it(`bloqueia envio para ${apiUrl} sem chamar fetch`, async () => {
      const result = await sendEvolutionTextMessage({
        config: { apiUrl, apiKey: "key", instanceName: "igreja" },
        to: "5511999998888",
        text: "oi",
      });
      expect(result.ok).toBe(false);
      expect(calls.some((call) => call.url.includes("/send/text"))).toBe(false);
    });
  }

  it("bloqueia a resolução de token em URL legada insegura", async () => {
    const resolved = await resolveEvolutionInstanceToken({
      apiUrl: "http://169.254.169.254",
      apiKey: "key",
      instanceName: "igreja",
    });
    expect(resolved.instance).toBeUndefined();
    expect(calls).toHaveLength(0);
  });

  it("bloqueia o registro de webhook em URL legada insegura", async () => {
    const result = await configureEvolutionWebhook({
      config: {
        apiUrl: "http://169.254.169.254",
        apiKey: "key",
        instanceName: "igreja",
      },
      webhookUrl: "https://app.test/api/webhooks/evolution",
    });
    expect(result.ok).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it("bloqueia a checagem de conexão em URL legada insegura", async () => {
    const result = await checkEvolutionConnection({
      apiUrl: "http://127.0.0.1:9000",
      apiKey: "key",
      instanceName: "igreja",
    });
    expect(result.ok).toBe(false);
    expect(calls).toHaveLength(0);
  });
});

describe("caminho feliz continua funcionando via evolutionFetch", () => {
  it("envia texto pela rota Go e devolve o id", async () => {
    responder = async () => json({ data: { id: "msg-1" } });
    const result = await sendEvolutionTextMessage({
      config: {
        apiUrl: "https://evo.example.com",
        apiKey: "instance-token",
        instanceName: "igreja",
      },
      to: "5511999998888",
      text: "oi",
    });
    expect(result.ok).toBe(true);
    expect(result.messageId).toBe("msg-1");
    const send = calls.find((call) => call.url.endsWith("/send/text"));
    expect(send?.url).toBe("https://evo.example.com/send/text");
    expect(send?.init?.redirect).toBe("error");
  });

  it("mostra 'digitando' antes do texto quando pedido", async () => {
    responder = async (url) =>
      url.endsWith("/send/text") ? json({ data: { id: "msg-1" } }) : json({ message: "success" });

    const result = await sendEvolutionTextMessage({
      config: {
        apiUrl: "https://evo.example.com",
        apiKey: "instance-token",
        instanceName: "igreja",
      },
      to: "5511999998888",
      text: "oi",
      typingDelayMs: 1500,
    });

    expect(result.ok).toBe(true);
    const presenceIndex = calls.findIndex((call) => call.url.endsWith("/message/presence"));
    const sendIndex = calls.findIndex((call) => call.url.endsWith("/send/text"));
    expect(presenceIndex).toBeGreaterThanOrEqual(0);
    expect(presenceIndex).toBeLessThan(sendIndex);
    const body = JSON.parse(String(calls[presenceIndex].init?.body));
    expect(body).toMatchObject({ number: "5511999998888", state: "composing", delay: 1500 });
  });

  it("presença com erro não impede o envio da mensagem", async () => {
    responder = async (url) =>
      url.endsWith("/message/presence")
        ? json({ error: "offline" }, 500)
        : json({ data: { id: "msg-2" } });

    const result = await sendEvolutionTextMessage({
      config: {
        apiUrl: "https://evo.example.com",
        apiKey: "instance-token",
        instanceName: "igreja",
      },
      to: "5511999998888",
      text: "oi",
      typingDelayMs: 1200,
    });

    expect(result.ok).toBe(true);
    expect(calls.some((call) => call.url.endsWith("/send/text"))).toBe(true);
  });

  it("registra o webhook pela rota Go", async () => {
    responder = async () => json({ ok: true });
    const result = await configureEvolutionWebhook({
      config: {
        apiUrl: "https://evo.example.com",
        apiKey: "instance-token",
        instanceName: "igreja",
      },
      webhookUrl: "https://app.test/api/webhooks/evolution",
    });
    expect(result.ok).toBe(true);
    expect(calls.some((call) => call.url.includes("/webhook/set/igreja"))).toBe(true);
  });
});

describe("nenhum fetch cru fora do ponto único", () => {
  it("instance-lifecycle, messaging e webhook usam apenas evolutionFetch", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    for (const file of [
      "src/lib/evolution/instance-lifecycle.ts",
      "src/lib/evolution/messaging.ts",
      "src/lib/evolution/webhook.ts",
    ]) {
      const source = readFileSync(join(process.cwd(), file), "utf8");
      expect(source, file).not.toMatch(/[^\w.]fetch\(/);
    }
  });
});