import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";

mock.module("server-only", () => ({}));
mock.module("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, retryAfter: null }),
  extractClientIp: () => "unknown",
  rateLimitHeaders: () => ({}),
  RATE_LIMIT_RULES: {},
}));

let channel: Record<string, unknown> | null = null;
let entitlementsEnabled = true;

type PlatformEvolutionConfig = {
  apiUrl: string;
  globalApiKey: string;
};

const DEFAULT_PLATFORM_CONFIG: PlatformEvolutionConfig = {
  apiUrl: "https://evo.example.com",
  globalApiKey: "GLOBAL_SECRET_DO_NOT_LEAK",
};
let platformConfig: PlatformEvolutionConfig | null = DEFAULT_PLATFORM_CONFIG;
let platformConfigSequence: (PlatformEvolutionConfig | null)[] = [];

let decryptSecretImpl: (
  value: string | null | undefined,
) => string | null = (value) => (value ? "INSTANCE_TOKEN" : null);
let evolutionInstances: { name: string; token: string }[] = [];
let qrStatus = 200;
let connectStatus = 200;
let statusStatus = 200;
let statusBody: Record<string, unknown> = { data: { state: "close" } };
let qrBodyOverride: Record<string, unknown> | null = null;

beforeEach(() => {
  platformConfig = DEFAULT_PLATFORM_CONFIG;
  platformConfigSequence = [];
  decryptSecretImpl = (value) => (value ? "INSTANCE_TOKEN" : null);
  evolutionInstances = [];
  qrStatus = 200;
  connectStatus = 200;
  statusStatus = 200;
  statusBody = { data: { state: "close" } };
  qrBodyOverride = null;
});

mock.module("@/lib/organizations", () => ({
  getOrganizationContext: async () => ({
    organization: { id: "org-1", name: "Igreja PCM", slug: "igreja-pcm" },
    isAdmin: true,
  }),
}));

mock.module("@/lib/app-url", () => ({ getAppBaseUrl: () => "https://app.test" }));

mock.module("@/lib/cache", () => ({
  remember: async (_key: string, _ttl: number, fetcher: () => Promise<unknown>) =>
    fetcher(),
  cacheDelete: async () => {},
  cacheInvalidateTags: async () => {},
  cacheGet: async () => null,
  cacheSet: async () => {},
}));

mock.module("@/lib/platform/evolution-config", () => ({
  getPlatformEvolutionConfig: async () => {
    if (platformConfigSequence.length > 0) {
      return platformConfigSequence.shift() ?? null;
    }
    return platformConfig;
  },
}));

mock.module("@/lib/secret-crypto", () => ({
  encryptSecret: (value: string) => `enc:${value}`,
  decryptSecret: (value: string | null | undefined) =>
    decryptSecretImpl(value),
}));

const realFetch = globalThis.fetch;
const fetchCalls: { url: string; init?: RequestInit }[] = [];
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  fetchCalls.push({ url, init });
  const body = url.endsWith("/instance/all")
    ? { data: evolutionInstances }
    : url.endsWith("/instance/status")
      ? statusBody
      : url.endsWith("/instance/qr")
      ? (qrBodyOverride ?? { data: { qrcode: "QRBASE64" } })
      : url.endsWith("/instance/connect")
        ? { message: "success" }
        : url.includes("/instance/create")
          ? { token: "token-criado" }
          : { data: [] };
  const status = url.endsWith("/instance/qr")
    ? qrStatus
    : url.endsWith("/instance/connect")
      ? connectStatus
      : url.endsWith("/instance/status")
        ? statusStatus
        : 200;
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}) as typeof fetch;

let inserted: Record<string, unknown> | null = null;
let lastUpdate: Record<string, unknown> | null = null;
mock.module("@/db", () => ({
  db: {
    query: {
      organizationNotificationChannel: {
        findFirst: async () => channel,
      },
      organizationPlatformSettings: {
        findFirst: async () => ({
          organizationId: "org-1",
          planId: "plan_pro",
          status: entitlementsEnabled ? "active" : "suspended",
          featureOverrides: {},
          notes: null,
        }),
      },
      platformPlan: {
        findFirst: async () => ({
          id: "plan_pro",
          slug: "pro",
          name: "Pro",
          featuresJson: {
            whatsapp_notifications: true,
            whatsapp_max_instances: 1,
          },
          isDefault: false,
        }),
      },
      platformIntegrationConfig: {
        findFirst: async () => ({
          provider: "evolution_whatsapp",
          isEnabled: true,
          encryptedSecrets: "enc:v1:x",
          lastHealthStatus: "healthy",
        }),
      },
    },
    insert: () => ({
      values: (values: Record<string, unknown>) => {
        inserted = values;
        return Promise.resolve();
      },
    }),
    update: () => ({
      set: (values: Record<string, unknown>) => {
        lastUpdate = values;
        return { where: async () => ({ rowCount: 1 }) };
      },
    }),
  },
  schema: {
    organizationNotificationChannel: {
      organizationId: "organization_id",
      channel: "channel",
    },
    organizationPlatformSettings: {
      organizationId: "organization_id",
    },
    platformPlan: { id: "id", isDefault: "is_default" },
    platformIntegrationConfig: { provider: "provider" },
  },
}));

afterAll(() => {
  globalThis.fetch = realFetch;
});

mock.module("@/lib/notification-service", () => ({
  getOrganizationEvolutionConfig: async () => ({
    channel,
    config: channel
      ? {
          apiUrl: "https://evo.example.com",
          apiKey: "INSTANCE_TOKEN",
          instanceName: String(channel.instanceName),
        }
      : null,
  }),
}));

const {
  getChurchWhatsAppViewAction,
  createChurchWhatsAppInstanceAction,
  refreshChurchWhatsAppQrAction,
  toggleChurchWhatsAppActiveAction,
  disconnectChurchWhatsAppInstanceAction,
  sendChurchWhatsAppTestMessageAction,
} = await import("@/app/actions/church-whatsapp");

describe("posse da instância no envio e na desconexão", () => {
  const ownershipError =
    "A instância do WhatsApp não pertence a esta igreja. Gere um novo QR Code para reconectar com segurança.";

  function ownedChannel(overrides: Record<string, unknown> = {}) {
    return {
      id: "ch-posse",
      organizationId: "org-1",
      instanceName: "om-igreja-pcm-abc12345",
      instanceToken: "enc:token",
      webhookSecret: "secret-1",
      managedByPlatform: true,
      ...overrides,
    };
  }

  it("não envia teste quando o nome da instância diverge", async () => {
    entitlementsEnabled = true;
    fetchCalls.length = 0;
    lastUpdate = null;
    evolutionInstances = [{ name: "om-outra-igreja-999", token: "INSTANCE_TOKEN" }];
    channel = ownedChannel({ instanceName: "om-igreja-pcm-antigo" });

    const result = await sendChurchWhatsAppTestMessageAction("11999998888");

    expect(result.ok).toBe(false);
    expect(result.error).toBe(ownershipError);
    expect(fetchCalls.some((call) => call.url.endsWith("/send/text"))).toBe(false);
    const update = lastUpdate as Record<string, unknown> | null;
    expect(update?.isActive).toBe(false);
    expect(update?.lastError).toBe(ownershipError);
  });

  it("rejeita token igual à chave global sem nenhuma chamada de rede", async () => {
    entitlementsEnabled = true;
    fetchCalls.length = 0;
    lastUpdate = null;
    decryptSecretImpl = (value) => (value ? "GLOBAL_SECRET_DO_NOT_LEAK" : null);
    channel = ownedChannel();

    const result = await sendChurchWhatsAppTestMessageAction("11999998888");

    expect(result.ok).toBe(false);
    expect(result.error).toBe(ownershipError);
    expect(fetchCalls).toHaveLength(0);
  });

  it("não desconecta quando o nome da instância diverge", async () => {
    entitlementsEnabled = true;
    fetchCalls.length = 0;
    lastUpdate = null;
    evolutionInstances = [{ name: "om-outra-igreja-999", token: "INSTANCE_TOKEN" }];
    channel = ownedChannel({ instanceName: "om-igreja-pcm-antigo" });

    const result = await disconnectChurchWhatsAppInstanceAction();

    expect(result.ok).toBe(false);
    expect(result.error).toBe(ownershipError);
    expect(fetchCalls.some((call) => call.url.endsWith("/instance/logout"))).toBe(false);
    const update = lastUpdate as Record<string, unknown> | null;
    expect(update?.isActive).toBe(false);
    expect(update?.lastError).toBe(ownershipError);
  });

  it("desconecta quando a posse é confirmada", async () => {
    entitlementsEnabled = true;
    fetchCalls.length = 0;
    evolutionInstances = [
      { name: "om-igreja-pcm-abc12345", token: "INSTANCE_TOKEN" },
    ];
    channel = ownedChannel();

    const result = await disconnectChurchWhatsAppInstanceAction();

    expect(result.ok).toBe(true);
    expect(fetchCalls.some((call) => call.url.endsWith("/instance/logout"))).toBe(true);
  });
});

describe("WhatsApp gerenciado da igreja", () => {
  it("estado bloqueado não expõe campos técnicos", async () => {
    entitlementsEnabled = false;
    channel = null;
    const view = await getChurchWhatsAppViewAction();
    expect(view?.state).toBe("blocked");
    const serialized = JSON.stringify(view);
    expect(serialized).not.toContain("apiUrl");
    expect(serialized).not.toContain("GLOBAL_SECRET");
  });

  it("estado pronto mostra apenas passos simples", async () => {
    entitlementsEnabled = true;
    channel = null;
    const view = await getChurchWhatsAppViewAction();
    expect(view?.state).toBe("ready");
  });

  it("não mostra conectado quando o provedor não confirma o login", async () => {
    entitlementsEnabled = true;
    lastUpdate = null;
    channel = {
      id: "ch-1",
      organizationId: "org-1",
      instanceName: "om-igreja-pcm-abc12345",
      instanceToken: "enc:token",
      webhookSecret: "secret-1",
      connectionStatus: "connected",
      connectedPhone: "5511999999999",
      connectedProfileName: "Igreja PCM",
      isActive: true,
    };

    const view = await getChurchWhatsAppViewAction();

    expect(view?.state).toBe("pairing");
    const update = lastUpdate as Record<string, unknown> | null;
    expect(update?.connectionStatus).toBe("disconnected");
    expect(JSON.stringify(view)).not.toContain("INSTANCE_TOKEN");
  });

  it("cria instância usando credenciais apenas no servidor", async () => {
    entitlementsEnabled = true;
    channel = null;
    const result = await createChurchWhatsAppInstanceAction();
    expect(result.ok).toBe(true);
    expect(result.qrCode).toBe("QRBASE64");
    expect(fetchCalls.some((call) => call.url.includes("/instance/create"))).toBe(true);
    expect(fetchCalls.some((call) => call.url.includes("/instance/connect"))).toBe(true);
    expect(fetchCalls.some((call) => call.url.endsWith("/instance/qr"))).toBe(true);

    const createCall = fetchCalls.find((call) => call.url.includes("/instance/create"));
    const createBody = JSON.parse(String(createCall?.init?.body)) as Record<string, unknown>;
    expect(createBody.name).toMatch(/^om-igreja-pcm-[0-9a-f]{8}$/);
    expect(createBody.token).toBeTruthy();
    expect(createBody).not.toHaveProperty("instanceName");

    const connectCall = fetchCalls.find((call) => call.url.includes("/instance/connect"));
    const connectHeaders = (connectCall?.init?.headers ?? {}) as Record<string, string>;
    expect(connectHeaders.apikey).toBeTruthy();
    expect(connectHeaders.instanceId).toBeUndefined();

    const serialized = JSON.stringify(result) + JSON.stringify(inserted);
    expect(serialized).not.toContain("GLOBAL_SECRET_DO_NOT_LEAK");
    expect(serialized).not.toContain("https://evo.example.com");
  });

  it("usa nome único por tentativa para não colidir com instância existente na Evolution", async () => {
    entitlementsEnabled = true;
    fetchCalls.length = 0;
    channel = null;
    await createChurchWhatsAppInstanceAction();
    const firstCall = fetchCalls.find((call) => call.url.includes("/instance/create"));
    const firstName = (JSON.parse(String(firstCall?.init?.body)) as { name: string }).name;

    channel = null;
    fetchCalls.length = 0;
    await createChurchWhatsAppInstanceAction();
    const secondCall = fetchCalls.find((call) => call.url.includes("/instance/create"));
    const secondName = (JSON.parse(String(secondCall?.init?.body)) as { name: string }).name;

    expect(firstName).toMatch(/^om-igreja-pcm-[0-9a-f]{8}$/);
    expect(secondName).toMatch(/^om-igreja-pcm-[0-9a-f]{8}$/);
    expect(secondName).not.toBe(firstName);
  });

  it("bloqueia renovação de QR em igreja suspensa", async () => {
    entitlementsEnabled = false;
    channel = { id: "ch-1", instanceName: "igreja-pcm", instanceToken: "enc:token", webhookSecret: "secret-1" };
    const result = await refreshChurchWhatsAppQrAction();
    expect(result.ok).toBe(false);
    expect(result.error).toContain("não liberado");
    entitlementsEnabled = true;
  });

  it("bloqueia ativação do canal em igreja suspensa", async () => {
    entitlementsEnabled = false;
    const result = await toggleChurchWhatsAppActiveAction(true);
    expect(result.ok).toBe(false);
    entitlementsEnabled = true;
  });

  it("migra canal legado e remove apiUrl/apiKey", async () => {
    entitlementsEnabled = true;
    channel = {
      id: "ch-legacy",
      organizationId: "org-1",
      instanceName: "igreja-legada",
      apiUrl: "https://api-antiga.example.com",
      apiKey: "legado-secreto",
      managedByPlatform: false,
    };
    const result = await createChurchWhatsAppInstanceAction();
    expect(result.ok).toBe(true);
    expect(lastUpdate).toMatchObject({
      managedByPlatform: true,
      apiUrl: null,
      apiKey: null,
    });
    expect(JSON.stringify(lastUpdate)).not.toContain("legado-secreto");
  });

  it("persiste webhookSecret ausente antes de renovar o QR", async () => {
    entitlementsEnabled = true;
    lastUpdate = null;
    channel = {
      id: "ch-2",
      instanceName: "igreja-pcm",
      instanceToken: "enc:token",
      webhookSecret: null,
      managedByPlatform: true,
    };
    const result = await refreshChurchWhatsAppQrAction();
    expect(result.ok).toBe(true);
    const update = lastUpdate as Record<string, unknown> | null;
    expect(update?.webhookSecret).toBeTruthy();
    expect(update?.webhookSecret).not.toBeNull();
  });

  it("recria a instância quando o token armazenado está ausente", async () => {
    entitlementsEnabled = true;
    fetchCalls.length = 0;
    lastUpdate = null;
    channel = {
      id: "ch-sem-token",
      organizationId: "org-1",
      instanceName: "igreja-pcm",
      instanceToken: null,
      webhookSecret: null,
      managedByPlatform: true,
    };

    const result = await refreshChurchWhatsAppQrAction();

    expect(fetchCalls.some((call) => call.url.includes("/instance/create"))).toBe(true);
    expect(fetchCalls.some((call) => call.url.includes("/instance/connect"))).toBe(true);

    const createCall = fetchCalls.find((call) => call.url.includes("/instance/create"));
    expect(createCall).toBeDefined();
    const createBody = JSON.parse(String(createCall?.init?.body)) as Record<string, unknown>;
    expect(createBody.name).toMatch(/^om-igreja-pcm-[0-9a-f]{8}$/);
    expect(createBody.name).not.toBe("igreja-pcm");
    expect(createBody.token).toBeTruthy();

    expect(result.ok).toBe(true);
    expect(result.qrCode).toBe("QRBASE64");

    const update = lastUpdate as Record<string, unknown> | null;
    expect(update).toMatchObject({
      managedByPlatform: true,
      connectionStatus: "disconnected",
    });
    expect(update?.instanceName).toMatch(/^om-igreja-pcm-[0-9a-f]{8}$/);
    expect(update?.instanceToken).toBe("enc:token-criado");
    expect(update?.webhookSecret).toBeTruthy();
    expect(update?.webhookSecret).not.toBeNull();

    const serialized = JSON.stringify(result) + JSON.stringify(update);
    expect(JSON.stringify(result)).not.toContain("token-criado");
    expect(update?.instanceToken).not.toBe("token-criado");
    expect(serialized).not.toContain("GLOBAL_SECRET");
    expect(serialized).not.toContain("https://evo.example.com");
  });

  it("orienta a criar a conexão quando não há canal ou instanceName", async () => {
    entitlementsEnabled = true;

    channel = null;
    const semCanal = await refreshChurchWhatsAppQrAction();
    expect(semCanal.ok).toBe(false);
    expect(semCanal.error).toBe(
      "Conexão não encontrada. Crie a conexão do WhatsApp em Configurações.",
    );

    channel = {
      id: "ch-sem-nome",
      instanceName: null,
      instanceToken: "enc:token",
      webhookSecret: "secret-1",
    };
    const semNome = await refreshChurchWhatsAppQrAction();
    expect(semNome.ok).toBe(false);
    expect(semNome.error).toBe(
      "Conexão não encontrada. Crie a conexão do WhatsApp em Configurações.",
    );
  });

  it("avisa quando o provedor global Evolution não está configurado", async () => {
    entitlementsEnabled = true;
    // A checagem de plano resolve o provedor fora do cache; simulamos o
    // provedor disponível ali e indisponível na execução da ação.
    platformConfigSequence = [DEFAULT_PLATFORM_CONFIG];
    platformConfig = null;
    channel = {
      id: "ch-sem-provedor",
      instanceName: "igreja-pcm",
      instanceToken: "enc:token",
      webhookSecret: "secret-1",
    };
    const result = await refreshChurchWhatsAppQrAction();
    expect(result.ok).toBe(false);
    expect(result.error).toBe(
      "Provedor de WhatsApp não configurado. Verifique a integração global Evolution.",
    );
    expect(result.error).not.toContain("GLOBAL_SECRET");
  });

  it("recria a instância quando o token armazenado é indecifrável", async () => {
    entitlementsEnabled = true;
    decryptSecretImpl = () => null;
    fetchCalls.length = 0;
    lastUpdate = null;
    channel = {
      id: "ch-token-corrompido",
      organizationId: "org-1",
      instanceName: "igreja-pcm",
      instanceToken: "enc:corrompido",
      webhookSecret: "secret-1",
      managedByPlatform: true,
    };

    const result = await refreshChurchWhatsAppQrAction();

    expect(fetchCalls.some((call) => call.url.includes("/instance/create"))).toBe(true);
    expect(fetchCalls.some((call) => call.url.includes("/instance/connect"))).toBe(true);
    expect(result.ok).toBe(true);
    expect(result.qrCode).toBe("QRBASE64");

    const update = lastUpdate as Record<string, unknown> | null;
    expect(update).toMatchObject({
      managedByPlatform: true,
      connectionStatus: "disconnected",
    });
    expect(update?.instanceName).toMatch(/^om-igreja-pcm-[0-9a-f]{8}$/);
    expect(update?.instanceToken).toBe("enc:token-criado");
    expect(update?.webhookSecret).toBeTruthy();
    expect(update?.webhookSecret).not.toBeNull();

    const serialized = JSON.stringify(result) + JSON.stringify(update);
    expect(JSON.stringify(result)).not.toContain("token-criado");
    expect(serialized).not.toContain("corrompido");
    expect(serialized).not.toContain("GLOBAL_SECRET");
    expect(serialized).not.toContain("https://evo.example.com");
  });

  it("NÃO adota a instância de outra igreja por prefixo de slug (cross-tenant)", async () => {
    entitlementsEnabled = true;
    fetchCalls.length = 0;
    lastUpdate = null;
    // Instância de OUTRA igreja cujo nome começa com `om-igreja-pcm-`.
    evolutionInstances = [
      { name: "om-igreja-pcm-316069-deadbeef", token: "token-da-vitima" },
    ];
    channel = {
      id: "ch-antigo",
      organizationId: "org-1",
      // Nome gravado não corresponde a nenhuma instância da lista.
      instanceName: "claudio",
      instanceToken: null,
      webhookSecret: null,
      managedByPlatform: true,
    };

    const result = await refreshChurchWhatsAppQrAction();

    // Nunca reutiliza o token alheio: cria a própria instância com nome novo.
    expect(fetchCalls.some((call) => call.url.includes("/instance/create"))).toBe(true);
    const connectCall = fetchCalls.find((call) => call.url.includes("/instance/connect"));
    const headers = (connectCall?.init?.headers ?? {}) as Record<string, string>;
    expect(headers.apikey).toBe("token-criado");
    expect(headers.apikey).not.toBe("token-da-vitima");
    expect(result.ok).toBe(true);

    const update = lastUpdate as Record<string, unknown> | null;
    expect(update?.instanceName).toMatch(/^om-igreja-pcm-[0-9a-f]{8}$/);
    expect(update?.instanceName).not.toBe("om-igreja-pcm-316069-deadbeef");
    expect(update?.instanceToken).toBe("enc:token-criado");
    expect(JSON.stringify(result) + JSON.stringify(update)).not.toContain("token-da-vitima");
  });

  it("adota apenas a instância de nome exato do próprio canal, com token validado", async () => {
    entitlementsEnabled = true;
    fetchCalls.length = 0;
    lastUpdate = null;
    evolutionInstances = [{ name: "om-igreja-pcm-abc12345", token: "token-validado" }];
    channel = {
      id: "ch-antigo",
      organizationId: "org-1",
      instanceName: "om-igreja-pcm-abc12345",
      instanceToken: null,
      webhookSecret: null,
      managedByPlatform: true,
    };

    const result = await refreshChurchWhatsAppQrAction();

    expect(fetchCalls.some((call) => call.url.endsWith("/instance/status"))).toBe(true);
    expect(fetchCalls.some((call) => call.url.includes("/instance/create"))).toBe(false);
    const connectCall = fetchCalls.find((call) => call.url.includes("/instance/connect"));
    const headers = (connectCall?.init?.headers ?? {}) as Record<string, string>;
    expect(headers.apikey).toBe("token-validado");
    expect(result.ok).toBe(true);

    const update = lastUpdate as Record<string, unknown> | null;
    expect(update?.instanceName).toBe("om-igreja-pcm-abc12345");
    expect(update?.instanceToken).toBe("enc:token-validado");
  });

  it("não persiste token de /instance/all quando o status autenticado falha", async () => {
    entitlementsEnabled = true;
    fetchCalls.length = 0;
    lastUpdate = null;
    statusStatus = 401;
    evolutionInstances = [{ name: "om-igreja-pcm-abc12345", token: "token-ilegivel" }];
    channel = {
      id: "ch-antigo",
      organizationId: "org-1",
      instanceName: "om-igreja-pcm-abc12345",
      instanceToken: null,
      webhookSecret: null,
      managedByPlatform: true,
    };

    const result = await refreshChurchWhatsAppQrAction();

    expect(fetchCalls.some((call) => call.url.includes("/instance/create"))).toBe(true);
    const connectCall = fetchCalls.find((call) => call.url.includes("/instance/connect"));
    const headers = (connectCall?.init?.headers ?? {}) as Record<string, string>;
    expect(headers.apikey).toBe("token-criado");

    const update = lastUpdate as Record<string, unknown> | null;
    expect(update?.instanceToken).toBe("enc:token-criado");
    expect(update?.instanceName).toMatch(/^om-igreja-pcm-[0-9a-f]{8}$/);
    const serialized = JSON.stringify(result) + JSON.stringify(update);
    expect(serialized).not.toContain("token-ilegivel");
  });

  it("reprovisiona quando o provedor reporta outro nome de instância", async () => {
    entitlementsEnabled = true;
    fetchCalls.length = 0;
    lastUpdate = null;
    // O token gravado pertence a uma instância com outro nome: posse não
    // confirmada.
    evolutionInstances = [
      { name: "om-outra-igreja-999", token: "INSTANCE_TOKEN" },
    ];
    channel = {
      id: "ch-sequestrado",
      organizationId: "org-1",
      instanceName: "om-igreja-pcm-antigo",
      instanceToken: "enc:token-alheio",
      webhookSecret: "secret-1",
      managedByPlatform: true,
    };

    const result = await refreshChurchWhatsAppQrAction();

    // Força provisionamento novo em vez de conectar com a instância alheia.
    expect(fetchCalls.some((call) => call.url.includes("/instance/create"))).toBe(true);
    const connectCall = fetchCalls.find((call) => call.url.includes("/instance/connect"));
    const headers = (connectCall?.init?.headers ?? {}) as Record<string, string>;
    expect(headers.apikey).toBe("token-criado");
    expect(result.ok).toBe(true);

    const update = lastUpdate as Record<string, unknown> | null;
    expect(update?.instanceName).toMatch(/^om-igreja-pcm-[0-9a-f]{8}$/);
    expect(update?.instanceName).not.toBe("om-igreja-pcm-antigo");
    expect(update?.instanceToken).toBe("enc:token-criado");
  });

  it("sincroniza o canal quando a instância já está logada (sem QR)", async () => {
    entitlementsEnabled = true;
    fetchCalls.length = 0;
    lastUpdate = null;
    evolutionInstances = [
      { name: "om-igreja-pcm-abc12345", token: "INSTANCE_TOKEN" },
    ];
    statusBody = { data: { Connected: true, state: "open" } };
    qrStatus = 400;
    qrBodyOverride = { error: "session already logged in" };
    channel = {
      id: "ch-logado",
      organizationId: "org-1",
      instanceName: "om-igreja-pcm-abc12345",
      instanceToken: "enc:token",
      webhookSecret: "secret-1",
      managedByPlatform: true,
    };

    const result = await refreshChurchWhatsAppQrAction();

    expect(result.ok).toBe(true);
    expect(result.alreadyConnected).toBe(true);
    expect(result.qrCode).toBeUndefined();
    expect(fetchCalls.some((call) => call.url.includes("/instance/create"))).toBe(false);
    const update = lastUpdate as Record<string, unknown> | null;
    expect(update?.connectionStatus).toBe("connected");
    expect(JSON.stringify(result) + JSON.stringify(update)).not.toContain("token");
  });

  it("reprovisiona quando o status do token gravado não responde", async () => {
    entitlementsEnabled = true;
    fetchCalls.length = 0;
    lastUpdate = null;
    statusStatus = 401;
    channel = {
      id: "ch-morto",
      organizationId: "org-1",
      instanceName: "om-igreja-pcm-abc12345",
      instanceToken: "enc:token-morto",
      webhookSecret: "secret-1",
      managedByPlatform: true,
    };

    const result = await refreshChurchWhatsAppQrAction();

    expect(fetchCalls.some((call) => call.url.includes("/instance/create"))).toBe(true);
    const update = lastUpdate as Record<string, unknown> | null;
    expect(update?.instanceToken).toBe("enc:token-criado");
    expect(JSON.stringify(result) + JSON.stringify(update)).not.toContain("token-morto");
  });

  it("salva nome e token no banco mesmo se o connect falhar", async () => {
    entitlementsEnabled = true;
    fetchCalls.length = 0;
    lastUpdate = null;
    connectStatus = 500;
    channel = {
      id: "ch-antigo",
      organizationId: "org-1",
      instanceName: "claudio",
      instanceToken: null,
      webhookSecret: null,
      managedByPlatform: true,
    };

    const result = await refreshChurchWhatsAppQrAction();

    expect(result.ok).toBe(false);
    const update = lastUpdate as Record<string, unknown> | null;
    expect(update?.instanceName).toMatch(/^om-igreja-pcm-[0-9a-f]{8}$/);
    expect(update?.instanceToken).toBe("enc:token-criado");
  });

  it("persiste a instância mesmo se a busca do QR falhar", async () => {
    entitlementsEnabled = true;
    fetchCalls.length = 0;
    lastUpdate = null;
    qrStatus = 500;
    channel = {
      id: "ch-antigo",
      organizationId: "org-1",
      instanceName: "claudio",
      instanceToken: null,
      webhookSecret: null,
      managedByPlatform: true,
    };

    const result = await refreshChurchWhatsAppQrAction();

    expect(result.ok).toBe(false);
    const update = lastUpdate as Record<string, unknown> | null;
    expect(update).not.toBeNull();
    expect(update?.instanceName).toMatch(/^om-igreja-pcm-[0-9a-f]{8}$/);
    expect(update?.instanceToken).toBe("enc:token-criado");
  });

  it("propaga passkeyStage e passkeyOpenUrl na criação e renovação sem retornar erro", async () => {
    entitlementsEnabled = true;
    channel = null;
    qrBodyOverride = {
      data: {
        passkeyStage: "waiting_browser",
        passkeyOpenUrl: "https://web.whatsapp.com/passkey-login?token=xyz",
      },
    };

    const created = await createChurchWhatsAppInstanceAction();
    expect(created.ok).toBe(true);
    expect(created.passkeyStage).toBe("waiting_browser");
    expect(created.passkeyOpenUrl).toBe(
      "https://web.whatsapp.com/passkey-login?token=xyz",
    );

    channel = {
      id: "ch-passkey",
      organizationId: "org-1",
      instanceName: "om-igreja-pcm-12345678",
      instanceToken: "enc:token",
      webhookSecret: "secret-1",
      managedByPlatform: true,
    };
    const refreshed = await refreshChurchWhatsAppQrAction();
    expect(refreshed.ok).toBe(true);
    expect(refreshed.passkeyStage).toBe("waiting_browser");
    expect(refreshed.passkeyOpenUrl).toBe(
      "https://web.whatsapp.com/passkey-login?token=xyz",
    );
  });
});
