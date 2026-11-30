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
let statusResponse: () => Promise<Response> = async () =>
  new Response(JSON.stringify({ data: { Connected: true, Name: "om-igreja-1-abc" } }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: string | URL | Request) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  calls.push(url);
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
    statusResponse = async () =>
      new Response(JSON.stringify({ data: { Connected: true, Name: "om-igreja-1-abc" } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
  });

  it("aceita a instância quando o status responde com o nome gravado", async () => {
    const result = await assertChannelOwnsInstance({ channel: platformChannel, ...BASE });
    expect(result).toEqual({ ok: true });
    expect(calls[0]).toBe("https://evo.example.com/instance/status");
  });

  it("recusa quando o token é a chave global, sem chamada de rede", async () => {
    decryptImpl = () => "global-secret";
    const result = await assertChannelOwnsInstance({ channel: platformChannel, ...BASE });
    expect(result).toEqual({ ok: false, reason: "global_key" });
    expect(calls).toHaveLength(0);
  });

  it("recusa quando o nome exposto diverge do gravado", async () => {
    statusResponse = async () =>
      new Response(JSON.stringify({ data: { Connected: true, Name: "om-outra-igreja-999" } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    const result = await assertChannelOwnsInstance({ channel: platformChannel, ...BASE });
    expect(result).toEqual({ ok: false, reason: "ownership_mismatch" });
  });

  it("recusa quando o token não responde", async () => {
    statusResponse = async () => new Response("{}", { status: 401 });
    const result = await assertChannelOwnsInstance({ channel: platformChannel, ...BASE });
    expect(result).toEqual({ ok: false, reason: "ownership_mismatch" });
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