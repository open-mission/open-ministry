import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";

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
  validateEvolutionInstanceToken,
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

  it("lê o QR Code capitalizado da Evolution Go e não confunde Code com imagem", async () => {
    responder = async (url) =>
      url.endsWith("/instance/qr")
        ? json({
            message: "success",
            data: {
              Qrcode: "data:image/png;base64,MAIUSCULO",
              Code: "https://wa.me/setting/2@abc",
            },
          })
        : json({ message: "success", data: { connected: true } });

    const qr = await getEvolutionInstanceQr({
      apiUrl: BASE.apiUrl,
      instanceToken: "instance-token",
    });
    expect(qr.ok).toBe(true);
    expect(qr.qrCode).toBe("data:image/png;base64,MAIUSCULO");
    expect(qr.pairingCode).toBe("https://wa.me/setting/2@abc");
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

  it("rejeita link de passkey fora do WhatsApp Web (allowlist de host)", async () => {
    const rejected = [
      "https://evil.test/passkey?session=1",
      "https://evil-whatsapp.com/passkey",
      "https://web.whatsapp.com.evil.test/passkey",
      "https://user@web.whatsapp.com/passkey",
      "https://user:pass@web.whatsapp.com/passkey",
      "http://web.whatsapp.com/passkey",
      "https://web.whatsapp.com:444/passkey",
      "https://web.whatsapp.com:8443/passkey",
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
    ];

    for (const candidate of rejected) {
      responder = async () => json({ data: { passkeyOpenUrl: candidate } });
      const result = await getEvolutionInstanceQr({
        apiUrl: BASE.apiUrl,
        instanceToken: "instance-token",
        retryDelaysMs: [],
      });
      expect(result.passkeyOpenUrl).toBeUndefined();
    }

    responder = async () =>
      json({ data: { passkeyOpenUrl: "https://faq.whatsapp.com/passkey" } });
    const allowedSubdomain = await getEvolutionInstanceQr({
      apiUrl: BASE.apiUrl,
      instanceToken: "instance-token",
      retryDelaysMs: [],
    });
    expect(allowedSubdomain.passkeyOpenUrl).toBe("https://faq.whatsapp.com/passkey");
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

  it("não devolve o corpo de erro da Evolution ao chamador", async () => {
    responder = async () =>
      json(
        { error: "internal: postgres://admin:secret@10.0.0.5/evolution unavailable" },
        400,
      );

    const result = await getEvolutionInstanceQr({
      apiUrl: BASE.apiUrl,
      instanceToken: "instance-token",
      retryDelaysMs: [0, 0],
    });

    expect(result.ok).toBe(false);
    expect(result.error).toBe("Falha ao obter QR Code (HTTP 400).");
    expect(result.error).not.toContain("postgres://");
    expect(result.error).not.toContain("10.0.0.5");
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

  it("não anuncia conectado enquanto o celular não vinculou (LoggedIn)", async () => {
    responder = async () => json({ data: { Connected: true, LoggedIn: false } });
    const pairing = await getEvolutionInstanceStatus({
      ...BASE,
      instanceToken: "instance-token",
    });
    expect(pairing.connected).toBe(false);

    responder = async () =>
      json({ data: { Connected: false, LoggedIn: true, Name: "Igreja PCM", Jid: "5511@s.whatsapp.net" } });
    const linked = await getEvolutionInstanceStatus({
      ...BASE,
      instanceToken: "instance-token",
    });
    expect(linked.connected).toBe(true);
    expect(linked.profileName).toBe("Igreja PCM");
    expect(linked.phone).toBe("5511@s.whatsapp.net");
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

  it("valida o token de /instance/all com GET /instance/status antes de aceitar", async () => {
    responder = async () => json({ data: { state: "close" } });
    const valid = await validateEvolutionInstanceToken({
      apiUrl: BASE.apiUrl,
      instanceToken: "instance-token",
      instanceName: "igreja-1",
    });
    expect(valid).toBe(true);
    expect(calls[0].url).toBe("https://evo.example.com/instance/status");
    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers.apikey).toBe("instance-token");
    expect(headers.instanceId).toBe("igreja-1");

    responder = async () => json({ message: "unauthorized" }, 401);
    const invalid = await validateEvolutionInstanceToken({
      apiUrl: BASE.apiUrl,
      instanceToken: "token-de-outra-igreja",
      instanceName: "igreja-1",
    });
    expect(invalid).toBe(false);
  });

  it("falha fechado para corpo vazio, HTML, global key, 302 e timeout", async () => {
    const validate = (token = "instance-token") =>
      validateEvolutionInstanceToken({
        apiUrl: BASE.apiUrl,
        instanceToken: token,
        instanceName: "igreja-1",
        globalApiKey: "global-secret",
      });

    responder = async () => json({});
    expect(await validate()).toBe(false);

    responder = async () =>
      new Response("<html>ok</html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      });
    expect(await validate()).toBe(false);

    calls.length = 0;
    responder = async () => json({ data: { state: "close" } });
    expect(await validate("global-secret")).toBe(false);
    expect(calls).toHaveLength(0);

    responder = async () =>
      new Response(null, { status: 302, headers: { location: "https://x.test" } });
    expect(await validate()).toBe(false);

    responder = async () => {
      throw Object.assign(new Error("timed out"), { name: "TimeoutError" });
    };
    expect(await validate()).toBe(false);
  });

  it("não usa data.Name (nome do perfil do WhatsApp) como identidade", async () => {
    // Regressão: Name é o PushName do aparelho, não o nome da instância.
    responder = async () =>
      json({ data: { Connected: true, LoggedIn: true, Name: "Igreja PCM" } });
    const valid = await validateEvolutionInstanceToken({
      apiUrl: BASE.apiUrl,
      instanceToken: "instance-token",
      instanceName: "om-igreja-1-abc",
    });
    expect(valid).toBe(true);
  });

  it("recusa quando o token pertence a outra instância em /instance/all", async () => {
    responder = async (url) =>
      url.endsWith("/instance/all")
        ? json({ data: [{ name: "om-outra-igreja-123", token: "instance-token" }] })
        : json({ data: { Connected: true, LoggedIn: true, Name: "Igreja PCM" } });
    const mismatch = await validateEvolutionInstanceToken({
      apiUrl: BASE.apiUrl,
      instanceToken: "instance-token",
      instanceName: "om-igreja-1-abc",
      globalApiKey: "global-secret",
    });
    expect(mismatch).toBe(false);
  });

  it("revalida a resolução DNS no runtime antes de qualquer fetch", async () => {
    const original = process.env.NODE_ENV;
    calls.length = 0;
    responder = async () => json({ data: [] });
    try {
      Object.defineProperty(process.env, "NODE_ENV", {
        value: "production",
        configurable: true,
        writable: true,
      });
      // `.invalid` nunca resolve: o guard roda no momento do uso, não só no save.
      const listed = await listEvolutionInstances({
        apiUrl: "https://blocked-host.invalid",
        globalApiKey: "global-secret",
      });
      expect(listed.ok).toBe(false);
      expect(listed.error).toBe("Host da API não permitido.");
      expect(calls).toHaveLength(0);
    } finally {
      Object.defineProperty(process.env, "NODE_ENV", {
        value: original,
        configurable: true,
        writable: true,
      });
    }
  });

  it("nenhum fetch do ciclo de vida escapa do helper evolutionFetch", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const source = readFileSync(
      join(process.cwd(), "src/lib/evolution/instance-lifecycle.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/[^\w.]fetch\(/);
  });
});

describe("nível de log do QR (observabilidade)", () => {
  function qrWith(status: number, body: unknown) {
    responder = async () => json(body, status);
    return getEvolutionInstanceQr({
      apiUrl: BASE.apiUrl,
      instanceToken: "instance-token",
      retryDelaysMs: [],
    });
  }

  it("400 'session already logged in' vira aviso, não erro", async () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    const error = spyOn(console, "error").mockImplementation(() => {});
    try {
      const result = await qrWith(400, { error: "session already logged in" });
      expect(result.ok).toBe(false);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(error).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
      error.mockRestore();
    }
  });

  it("400 de passkey em andamento vira aviso", async () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    const error = spyOn(console, "error").mockImplementation(() => {});
    try {
      await qrWith(400, { error: "passkey verification pending" });
      expect(warn).toHaveBeenCalledTimes(1);
      expect(error).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
      error.mockRestore();
    }
  });

  it("500 continua sendo erro", async () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    const error = spyOn(console, "error").mockImplementation(() => {});
    try {
      await qrWith(500, { error: "internal error" });
      expect(error).toHaveBeenCalledTimes(1);
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
      error.mockRestore();
    }
  });

  it("401/403 continuam sendo erro", async () => {
    for (const status of [401, 403]) {
      const warn = spyOn(console, "warn").mockImplementation(() => {});
      const error = spyOn(console, "error").mockImplementation(() => {});
      try {
        await qrWith(status, { error: "unauthorized" });
        expect(error).toHaveBeenCalledTimes(1);
        expect(warn).not.toHaveBeenCalled();
      } finally {
        warn.mockRestore();
        error.mockRestore();
      }
    }
  });

  it("Sentry só converte console.error em evento (warn fica como log)", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    for (const configFile of ["sentry.server.config.ts", "sentry.client.config.ts"]) {
      const source = readFileSync(join(process.cwd(), configFile), "utf8");
      const captureBlock = source.slice(source.indexOf("captureConsoleIntegration"));
      const levels = captureBlock.slice(0, 120);
      expect(levels, configFile).toContain('levels: ["error"]');
      expect(levels, configFile).not.toContain('"warn"');
    }
  });
});
