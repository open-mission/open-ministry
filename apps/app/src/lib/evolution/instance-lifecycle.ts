import { randomUUID } from "node:crypto";

import { parseEvolutionApiUrl, assertEvolutionUrlResolvedSafe } from "./url-safety";

/** Ciclo de vida da instância e saúde do servidor Evolution Go. */
function lifecycleError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.name === "TimeoutError") {
    return "Tempo esgotado ao contatar o servidor Evolution.";
  }
  return fallback;
}

function readToken(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  return null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

const EVOLUTION_GO_EVENTS = ["MESSAGE", "CONNECTION"] as const;

export function sanitizePasskeyOpenUrl(value: unknown): string | undefined {
  const raw = readToken(value);
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function extractEvolutionQrCode(
  body: Record<string, unknown> | null,
  includeTopLevelCode = false,
): string | undefined {
  const data = asRecord(body?.data);
  return (
    readToken(data?.qrcode) ??
    readToken(data?.base64) ??
    readToken(body?.qrcode) ??
    readToken(body?.base64) ??
    readToken(data?.code) ??
    (includeTopLevelCode ? readToken(body?.code) : null) ??
    undefined
  );
}

function extractEvolutionPasskey(body: Record<string, unknown> | null): {
  passkeyStage?: string;
  passkeyOpenUrl?: string;
} {
  const data = asRecord(body?.data);
  const passkeyStage =
    readToken(data?.passkeyStage) ?? readToken(body?.passkeyStage) ?? undefined;
  const passkeyOpenUrl =
    sanitizePasskeyOpenUrl(data?.passkeyOpenUrl) ??
    sanitizePasskeyOpenUrl(body?.passkeyOpenUrl);
  return { passkeyStage, passkeyOpenUrl };
}

export type EvolutionHealthResult = {
  ok: boolean;
  latencyMs: number | null;
  instanceCount: number;
  status: string;
  error?: string;
};

/** checa saúde do servidor Evolution Go e conta instâncias. */
export async function checkEvolutionPlatformHealth({
  apiUrl,
  globalApiKey,
}: {
  apiUrl: string;
  globalApiKey: string;
}): Promise<EvolutionHealthResult> {
  const baseUrl = parseEvolutionApiUrl(apiUrl);
  if (!baseUrl || !globalApiKey.trim()) {
    return {
      ok: false,
      latencyMs: null,
      instanceCount: 0,
      status: "invalid_config",
      error: "URL da API ou chave global inválida.",
    };
  }
  if (!(await assertEvolutionUrlResolvedSafe(new URL(baseUrl)))) {
    return {
      ok: false,
      latencyMs: null,
      instanceCount: 0,
      status: "blocked_host",
      error: "Host da API não permitido.",
    };
  }

  const started = Date.now();
  try {
    const response = await fetch(`${baseUrl}/instance/all`, {
      method: "GET",
      headers: { apikey: globalApiKey.trim() },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    const latencyMs = Date.now() - started;

    if (!response.ok) {
      return {
        ok: false,
        latencyMs,
        instanceCount: 0,
        status: `http_${response.status}`,
        error: `Servidor Evolution respondeu HTTP ${response.status}.`,
      };
    }

    const body = await response.json().catch(() => null);
    const list = Array.isArray(body?.data)
      ? body.data
      : Array.isArray(body)
        ? body
        : [];
    return {
      ok: true,
      latencyMs,
      instanceCount: list.length,
      status: "healthy",
    };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      instanceCount: 0,
      status: "unreachable",
      error: lifecycleError(error, "Não foi possível contatar o servidor Evolution."),
    };
  }
}

export type EvolutionInstanceSummary = {
  id?: string;
  name: string;
  token?: string;
};

/** Lista instâncias com a chave global para adotar uma já criada. */
export async function listEvolutionInstances({
  apiUrl,
  globalApiKey,
}: {
  apiUrl: string;
  globalApiKey: string;
}): Promise<{ ok: boolean; instances: EvolutionInstanceSummary[]; error?: string }> {
  const baseUrl = parseEvolutionApiUrl(apiUrl);
  if (!baseUrl || !globalApiKey.trim()) {
    return { ok: false, instances: [], error: "Configuração da Evolution incompleta." };
  }

  try {
    const response = await fetch(`${baseUrl}/instance/all`, {
      method: "GET",
      headers: { apikey: globalApiKey.trim() },
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });

    if (!response.ok) {
      return { ok: false, instances: [], error: `Falha ao listar instâncias (HTTP ${response.status}).` };
    }

    const body = await response.json().catch(() => null);
    const raw = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : [];
    const instances = raw
      .map((item: Record<string, unknown>) => ({
        id: readToken(item?.id) ?? undefined,
        name: readToken(item?.name) ?? "",
        token: readToken(item?.token) ?? undefined,
      }))
      .filter((item: EvolutionInstanceSummary) => item.name);
    return { ok: true, instances };
  } catch (error) {
    return {
      ok: false,
      instances: [],
      error: lifecycleError(error, "Erro ao listar instâncias da Evolution."),
    };
  }
}

export type EvolutionInstanceResult = {
  ok: boolean;
  instanceToken?: string;
  error?: string;
};

export async function createEvolutionInstance({
  apiUrl,
  globalApiKey,
  instanceName,
  webhookUrl,
}: {
  apiUrl: string;
  globalApiKey: string;
  instanceName: string;
  webhookUrl: string;
}): Promise<EvolutionInstanceResult> {
  const baseUrl = parseEvolutionApiUrl(apiUrl);
  const name = instanceName.trim();
  if (!baseUrl || !globalApiKey.trim() || !name) {
    return { ok: false, error: "Configuração da Evolution incompleta." };
  }

  // Evolution Go: /instance/create usa GLOBAL_API_KEY e espera `name` e
  // `token`. Geramos o token aqui para garantir que sempre haja um segredo
  // utilizável mesmo se a resposta não o devolver.
  const instanceToken = randomUUID();

  try {
    const response = await fetch(`${baseUrl}/instance/create`, {
      method: "POST",
      headers: {
        apikey: globalApiKey.trim(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name,
        token: instanceToken,
        webhook: webhookUrl,
        webhookEvents: [...EVOLUTION_GO_EVENTS],
      }),
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `Falha ao criar instância na Evolution (HTTP ${response.status}).`,
      };
    }

    const body = await response.json().catch(() => null);
    return {
      ok: true,
      instanceToken:
        readToken(body?.token) ??
        readToken(body?.data?.token) ??
        readToken(body?.instance?.token) ??
        instanceToken,
    };
  } catch (error) {
    return {
      ok: false,
      error: lifecycleError(error, "Erro ao criar instância na Evolution."),
    };
  }
}

export type EvolutionConnectResult = {
  ok: boolean;
  qrCode?: string;
  pairingCode?: string;
  passkeyStage?: string;
  passkeyOpenUrl?: string;
  error?: string;
};

export async function connectEvolutionInstance({
  apiUrl,
  globalApiKey,
  instanceToken,
  instanceName,
  webhookUrl,
}: {
  apiUrl: string;
  globalApiKey: string;
  instanceToken: string;
  instanceName: string;
  webhookUrl: string;
}): Promise<EvolutionConnectResult> {
  const baseUrl = parseEvolutionApiUrl(apiUrl);
  if (!baseUrl || !instanceName.trim()) {
    return { ok: false, error: "Instância inválida." };
  }
  const token = instanceToken.trim() || globalApiKey.trim();
  if (!token) return { ok: false, error: "Token da instância ausente." };

  try {
    // Evolution Go identifica a instância pelo token no header `apikey` —
    // não há header `instanceId`. O QR é publicado em /instance/qr.
    const response = await fetch(`${baseUrl}/instance/connect`, {
      method: "POST",
      headers: {
        apikey: token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        webhookUrl,
        subscribe: [...EVOLUTION_GO_EVENTS],
      }),
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `Falha ao conectar a instância (HTTP ${response.status}).`,
      };
    }

    const body = asRecord(await response.json().catch(() => null));
    // Versões antigas devolvem o QR aqui; a Evolution Go não.
    const qrCode = extractEvolutionQrCode(body, false);
    const data = asRecord(body?.data);
    const pairingCode =
      readToken(data?.pairingCode) ??
      readToken(body?.pairingCode) ??
      readToken(body?.code) ??
      undefined;
    const passkey = extractEvolutionPasskey(body);

    return {
      ok: true,
      qrCode,
      pairingCode,
      passkeyStage: passkey.passkeyStage,
      passkeyOpenUrl: passkey.passkeyOpenUrl,
    };
  } catch (error) {
    return {
      ok: false,
      error: lifecycleError(error, "Erro ao conectar a instância."),
    };
  }
}

export type EvolutionQrResult = {
  ok: boolean;
  qrCode?: string;
  pairingCode?: string;
  passkeyStage?: string;
  passkeyOpenUrl?: string;
  error?: string;
};

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Busca o QR Code gerado pela Evolution Go após /instance/connect. */
export async function getEvolutionInstanceQr({
  apiUrl,
  instanceToken,
  retryDelaysMs = [1000, 2000],
}: {
  apiUrl: string;
  instanceToken: string;
  /** Intervalos entre tentativas; injetável em testes. */
  retryDelaysMs?: number[];
}): Promise<EvolutionQrResult> {
  const baseUrl = parseEvolutionApiUrl(apiUrl);
  if (!baseUrl || !instanceToken.trim()) {
    return { ok: false, error: "Token da instância ausente." };
  }

  const attempts = 1 + retryDelaysMs.length;
  let lastError = "A Evolution não retornou QR Code nem código de pareamento.";

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/instance/qr`, {
        method: "GET",
        headers: { apikey: instanceToken.trim() },
        redirect: "error",
        signal: AbortSignal.timeout(12000),
        cache: "no-store",
      });

      const body = asRecord(await response.json().catch(() => null));
      const detail = readToken(body?.error) ?? readToken(body?.message);

      if (!response.ok) {
        lastError = detail
          ? `A Evolution não retornou QR Code: ${detail.slice(0, 200)}`
          : `Falha ao obter QR Code (HTTP ${response.status}).`;
        // Erro de autenticação não melhora com nova tentativa.
        if (response.status === 401 || response.status === 403) return { ok: false, error: lastError };
      } else {
        const qrCode = extractEvolutionQrCode(body, true);
        const data = asRecord(body?.data);
        const pairingCode =
          readToken(data?.pairingCode) ?? readToken(body?.pairingCode) ?? undefined;

        if (qrCode || pairingCode) return { ok: true, qrCode, pairingCode };

        const { passkeyStage, passkeyOpenUrl } = extractEvolutionPasskey(body);
        if (passkeyStage || passkeyOpenUrl) {
          return {
            ok: true,
            passkeyStage,
            passkeyOpenUrl,
          };
        }

        if (detail) lastError = `A Evolution não retornou QR Code: ${detail.slice(0, 200)}`;
      }

      if (attempt < attempts - 1) await wait(retryDelaysMs[attempt]);
    } catch (error) {
      lastError = lifecycleError(error, "Erro ao obter o QR Code da Evolution.");
      if (attempt < attempts - 1) await wait(retryDelaysMs[attempt]);
    }
  }

  return { ok: false, error: lastError };
}

export type EvolutionStatusResult = {
  ok: boolean;
  connected: boolean;
  state: string;
  phone?: string;
  profileName?: string;
  error?: string;
};

export async function getEvolutionInstanceStatus({
  apiUrl,
  globalApiKey,
  instanceToken,
  instanceName,
}: {
  apiUrl: string;
  globalApiKey: string;
  instanceToken: string;
  instanceName: string;
}): Promise<EvolutionStatusResult> {
  const baseUrl = parseEvolutionApiUrl(apiUrl);
  if (!baseUrl || !instanceName.trim()) {
    return { ok: false, connected: false, state: "invalid", error: "Instância inválida." };
  }
  const token = instanceToken.trim() || globalApiKey.trim();

  try {
    const response = await fetch(`${baseUrl}/instance/status`, {
      method: "GET",
      headers: { apikey: token, instanceId: instanceName.trim() },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return {
        ok: false,
        connected: false,
        state: `http_${response.status}`,
        error: `Falha ao consultar status (HTTP ${response.status}).`,
      };
    }

    const body = await response.json().catch(() => null);
    const data = body?.data ?? body ?? {};
    const state = String(data.state ?? data.ConnectionStatus ?? "unknown");
    const connected =
      data.Connected === true ||
      state.toLowerCase() === "open" ||
      state.toLowerCase() === "connected";

    return {
      ok: true,
      connected,
      state,
      phone: readToken(data.jid ?? data.phone) ?? undefined,
      profileName: readToken(data.name ?? data.profileName) ?? undefined,
    };
  } catch (error) {
    return {
      ok: false,
      connected: false,
      state: "unreachable",
      error: lifecycleError(error, "Não foi possível consultar o status da instância."),
    };
  }
}

export async function disconnectEvolutionInstance({
  apiUrl,
  globalApiKey,
  instanceToken,
  instanceName,
}: {
  apiUrl: string;
  globalApiKey: string;
  instanceToken: string;
  instanceName: string;
}): Promise<{ ok: boolean; error?: string }> {
  const baseUrl = parseEvolutionApiUrl(apiUrl);
  if (!baseUrl || !instanceName.trim()) {
    return { ok: false, error: "Instância inválida." };
  }
  const token = instanceToken.trim() || globalApiKey.trim();
  try {
    const response = await fetch(`${baseUrl}/instance/logout`, {
      method: "DELETE",
      headers: { apikey: token },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      return { ok: false, error: `Falha ao desconectar (HTTP ${response.status}).` };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: lifecycleError(error, "Erro ao desconectar instância.") };
  }
}

export async function deleteEvolutionInstance({
  apiUrl,
  globalApiKey,
  instanceToken,
  instanceName,
}: {
  apiUrl: string;
  globalApiKey: string;
  instanceToken: string;
  instanceName: string;
}): Promise<{ ok: boolean; error?: string }> {
  const baseUrl = parseEvolutionApiUrl(apiUrl);
  if (!baseUrl || !instanceName.trim()) {
    return { ok: false, error: "Instância inválida." };
  }
  const token = instanceToken.trim() || globalApiKey.trim();
  try {
    const response = await fetch(
      `${baseUrl}/instance/delete/${encodeURIComponent(instanceName.trim())}`,
      {
        method: "DELETE",
        headers: { apikey: token },
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok && response.status !== 404) {
      return { ok: false, error: `Falha ao excluir instância (HTTP ${response.status}).` };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: lifecycleError(error, "Erro ao excluir instância.") };
  }
}
