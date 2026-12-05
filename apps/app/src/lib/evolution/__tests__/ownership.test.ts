import { beforeEach, describe, expect, it, mock } from "bun:test";

mock.module("server-only", () => ({}));

let decryptImpl: (value: string | null | undefined) => string | null = (value) =>
  value ? "instance-token" : null;
mock.module("@/lib/secret-crypto", () => ({
  decryptSecret: (value: string | null | undefined) => decryptImpl(value),
  encryptSecret: (value: string) => `enc:${value}`,
}));

const updates: Record<string, unknown>[] = [];
const cacheDeletes: string[] = [];
mock.module("@/lib/cache", () => ({
  cacheDelete: async (...keys: string[]) => {
    cacheDeletes.push(...keys);
  },
  remember: async (_key: string, _ttl: number, fetcher: () => Promise<unknown>) => fetcher(),
}));

mock.module("@/db", () => ({
  db: {
    update: () => ({
      set: (values: Record<string, unknown>) => {
        updates.push(values);
        return { where: async () => ({ rowCount: 1 }) };
      },
    }),
  },
  schema: {
    organizationNotificationChannel: {
      id: "id",
      organizationId: "organization_id",
      channel: "channel",
    },
  },
}));

const calls: string[] = [];
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

let allResponse: () => Promise<Response> = async () =>
  json({ data: [{ id: "inst-1", name: "om-igreja-1-abc", token: "instance-token" }] });
let statusResponse: () => Promise<Response> = async () =>
  json({
    message: "success",
    data: { Connected: true, LoggedIn: true, Name: "Igreja PCM" },
  });

const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: string | URL | Request) => {
  const url =
    typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  calls.push(url);
  if (url.endsWith("/instance/all")) return allResponse();
  return statusResponse();
}) as typeof fetch;

const { assertChannelOwnsInstance, markChannelNeedsRepair, CHANNEL_OWNERSHIP_ERROR } =
  await import("@/lib/evolution/ownership");

const BASE = {
  apiUrl: "https://evo.example.com",
  globalApiKey: "global-secret",
};

const platformChannel = {
  instanceName: "om-igreja-1-abc",
  instanceToken: "enc:token",
  managedByPlatform: true,
};

describe("assertChannelOwnsInstance", () => {
  beforeEach(() => {
    calls.length = 0;
    updates.length = 0;
    cacheDeletes.length = 0;
    decryptImpl = (value) => (value ? "instance-token" : null);
    allResponse = async () =>
      json({ data: [{ id: "inst-1", name: "om-igreja-1-abc", token: "instance-token" }] });
    statusResponse = async () =>
      json({
        message: "success",
        data: { Connected: true, LoggedIn: true, Name: "Igreja PCM" },
      });
  });

  it("aceita a instância listada em /instance/all mesmo com Name de perfil diferente", async () => {
    // Regressão: data.Name é o PushName do WhatsApp, não o nome da instância.
    const result = await assertChannelOwnsInstance({ channel: platformChannel, ...BASE });
    expect(result).toEqual({ ok: true });
    expect(calls[0]).toBe("https://evo.example.com/instance/all");
  });

  it("recusa quando o token pertence a uma instância com outro nome", async () => {
    allResponse = async () =>
      json({ data: [{ name: "om-outra-igreja-999", token: "instance-token" }] });
    const result = await assertChannelOwnsInstance({ channel: platformChannel, ...BASE });
    expect(result).toEqual({ ok: false, reason: "ownership_mismatch" });
  });

  it("recusa quando o token não aparece em /instance/all", async () => {
    allResponse = async () =>
      json({ data: [{ name: "om-igreja-1-abc", token: "outro-token" }] });
    const result = await assertChannelOwnsInstance({ channel: platformChannel, ...BASE });
    expect(result).toEqual({ ok: false, reason: "ownership_mismatch" });
  });

  it("trata indisponibilidade do provedor como unreachable, não como troca de dono", async () => {
    allResponse = async () => json({ error: "boom" }, 500);
    statusResponse = async () => json({ error: "boom" }, 503);
    const result = await assertChannelOwnsInstance({ channel: platformChannel, ...BASE });
    expect(result).toEqual({ ok: false, reason: "instance_unreachable" });
  });

  it("token rejeitado pelo status vira mismatch quando /instance/all falha", async () => {
    allResponse = async () => json({ error: "boom" }, 500);
    statusResponse = async () => json({ error: "unauthorized" }, 401);
    const result = await assertChannelOwnsInstance({ channel: platformChannel, ...BASE });
    expect(result).toEqual({ ok: false, reason: "ownership_mismatch" });
  });

  it("recusa quando o token é a chave global, sem chamada de rede", async () => {
    decryptImpl = () => "global-secret";
    const result = await assertChannelOwnsInstance({ channel: platformChannel, ...BASE });
    expect(result).toEqual({ ok: false, reason: "global_key" });
    expect(calls).toHaveLength(0);
  });

  it("recusa canal sem nome ou com token ilegível", async () => {
    expect(
      await assertChannelOwnsInstance({
        channel: { ...platformChannel, instanceName: null },
        ...BASE,
      }),
    ).toEqual({ ok: false, reason: "missing_instance" });

    decryptImpl = () => null;
    expect(
      await assertChannelOwnsInstance({ channel: platformChannel, ...BASE }),
    ).toEqual({ ok: false, reason: "unreadable_token" });
  });

  it("sinaliza canal legado para o chamador decidir (sem instância da plataforma)", async () => {
    const result = await assertChannelOwnsInstance({
      channel: { ...platformChannel, managedByPlatform: false },
      ...BASE,
    });
    expect(result).toEqual({ ok: false, reason: "legacy_channel" });
    expect(calls).toHaveLength(0);
  });
});

describe("markChannelNeedsRepair", () => {
  it("derruba o canal, grava erro sem token e invalida o cache da org", async () => {
    await markChannelNeedsRepair("org-1", "ch-1");
    expect(updates[0]).toMatchObject({
      connectionStatus: "disconnected",
      isActive: false,
      lastError: CHANNEL_OWNERSHIP_ERROR,
    });
    expect(JSON.stringify(updates[0])).not.toContain("instance-token");
    expect(cacheDeletes).toContain("org:org-1:evolution-config:v2");
  });
});

process.on("exit", () => {
  globalThis.fetch = realFetch;
});
