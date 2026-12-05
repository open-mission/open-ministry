import { randomUUID } from "node:crypto";

import { sanitizeWhatsAppWebUrl } from "@/lib/whatsapp-web-url";

import { evolutionFetch, describeEvolutionNetworkError } from "./http";
import { parseEvolutionApiUrl } from "./url-safety";

/** Ciclo de vida da instância e saúde do servidor Evolution Go. */
function lifecycleError(error: unknown, fallback: string): string {
  return describeEvolutionNetworkError(error, fallback);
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

/**
 * A Evolution Go devolve `Qrcode`/`Code` capitalizados em produção, enquanto o
 * código-fonte do provedor usa `qrcode`/`code`. Lê as duas grafias: a primeira
 * chave não vazia vence.
 */
function readField(record: unknown, ...keys: string[]): string | null {
  const obj = asRecord(record);
  if (!obj) return null;
  for (const key of keys) {
    const value = readToken(obj[key]);
    if (value) return value;
  }
  return null;
}

/**
 * `Code` do provedor é o link `https://wa.me/...`, não a imagem do QR. Só aceita
 * o campo como imagem quando ele realmente parece base64 de imagem.
 */
function looksLikeQrImage(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (/^data:image\//i.test(trimmed)) return true;
  if (/^https?:\/\//i.test(trimmed)) return false;
  return trimmed.length > 120;
}

const EVOLUTION_GO_EVENTS = ["MESSAGE", "CONNECTION"] as const;

export function sanitizePasskeyOpenUrl(value: unknown): string | undefined {
  return sanitizeWhatsAppWebUrl(value) ?? undefined;
}

function extractEvolutionQrCode(
  body: Record<string, unknown> | null,
  includeTopLevelCode = false,
): string | undefined {
  const data = asRecord(body?.data);
  const image =
    readField(data, "qrcode", "Qrcode", "base64", "Base64") ??
    readField(body, "qrcode", "Qrcode", "base64", "Base64");
  if (image) return image;

  // Versões antigas guardam a imagem em `code`; só aceita se parecer imagem.
  const legacy = readField(data, "code", "Code") ?? (includeTopLevelCode ? readField(body, "code", "Code") : null);
  return looksLikeQrImage(legacy) ? (legacy ?? undefined) : undefined;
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
  const started = Date.now();
  try {
    const outcome = await evolutionFetch({
      apiUrl: baseUrl,
      path: "/instance/all",
      init: { method: "GET", headers: { apikey: globalApiKey.trim() } },
      timeoutMs: 8000,
    });
    if (!outcome.ok) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        instanceCount: 0,
        status: outcome.reason === "blocked_host" ? "blocked_host" : "unreachable",
        error: outcome.error,
      };
    }
    const response = outcome.response;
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
    const outcome = await evolutionFetch({
      apiUrl: baseUrl,
      path: "/instance/all",
      init: { method: "GET", headers: { apikey: globalApiKey.trim() } },
    });
    if (!outcome.ok) {
      return { ok: false, instances: [], error: outcome.error };
    }
    const response = outcome.response;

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
    const outcome = await evolutionFetch({
      apiUrl: baseUrl,
      path: "/instance/create",
      init: {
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
      },
    });
    if (!outcome.ok) {
      return { ok: false, error: outcome.error };
    }
    const response = outcome.response;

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
    const outcome = await evolutionFetch({
      apiUrl: baseUrl,
      path: "/instance/connect",
      init: {
        method: "POST",
        headers: {
          apikey: token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          webhookUrl,
          subscribe: [...EVOLUTION_GO_EVENTS],
        }),
      },
    });
    if (!outcome.ok) return { ok: false, error: outcome.error };
    const response = outcome.response;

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
      readField(data, "pairingCode", "PairingCode", "code", "Code") ??
      readField(body, "pairingCode", "PairingCode", "code", "Code") ??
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
  /** A instância já está pareada: não há QR para exibir, e isso não é erro. */
  alreadyLoggedIn?: boolean;
};

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Falhas esperadas do `/instance/qr` que não são erro de aplicação:
 * - 400 "session already logged in": o QR foi renovado com o WhatsApp já pareado;
 * - 400 de passkey em andamento: o pareamento exige autenticação no navegador.
 * Esses casos vão para `console.warn` (breadcrumb/log no Sentry), não para
 * `console.error` — assim não viram issue e não escondem erro real.
 */
const EXPECTED_QR_400_DETAILS = [/session already logged in/i, /passkey/i];

function isExpectedQrUnavailable(status: number, detail: string | null): boolean {
  if (status !== 400) return false;
  const text = detail ?? "";
  return EXPECTED_QR_400_DETAILS.some((pattern) => pattern.test(text));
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
      const outcome = await evolutionFetch({
        apiUrl: baseUrl,
        path: "/instance/qr",
        init: { method: "GET", headers: { apikey: instanceToken.trim() } },
      });
      if (!outcome.ok) {
        lastError = outcome.error;
        if (attempt < attempts - 1) await wait(retryDelaysMs[attempt]);
        continue;
      }
      const response = outcome.response;
      const body = asRecord(await response.json().catch(() => null));
      // O corpo de erro da Evolution fica só no log interno: nunca vai para o
      // navegador (pode carregar detalhes de infraestrutura interna).
      const detail = readToken(body?.error) ?? readToken(body?.message);

      if (!response.ok) {
        const message = `[evolution] QR HTTP ${response.status}: ${(detail ?? "").slice(0, 200)}`;
        if (isExpectedQrUnavailable(response.status, detail)) {
          console.warn(message);
        } else {
          console.error(message);
        }
        // Instância já pareada: não é falha e a tela deve mostrar "conectado".
        if (response.status === 400 && /session already logged in/i.test(detail ?? "")) {
          return {
            ok: false,
            alreadyLoggedIn: true,
            error: "O WhatsApp já está conectado nesta instância.",
          };
        }
        lastError = `Falha ao obter QR Code (HTTP ${response.status}).`;
        // Erro de autenticação não melhora com nova tentativa.
        if (response.status === 401 || response.status === 403) return { ok: false, error: lastError };
      } else {
        const qrCode = extractEvolutionQrCode(body, true);
        const data = asRecord(body?.data);
        const pairingCode =
          readField(data, "pairingCode", "PairingCode", "code", "Code") ??
          readField(body, "pairingCode", "PairingCode", "code", "Code") ??
          undefined;

        if (qrCode || pairingCode) return { ok: true, qrCode, pairingCode };

        const { passkeyStage, passkeyOpenUrl } = extractEvolutionPasskey(body);
        if (passkeyStage || passkeyOpenUrl) {
          return {
            ok: true,
            passkeyStage,
            passkeyOpenUrl,
          };
        }

        if (detail) console.error(`[evolution] QR indisponível: ${detail.slice(0, 200)}`);
        lastError = "A Evolution não retornou QR Code nem código de pareamento.";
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
    const outcome = await evolutionFetch({
      apiUrl: baseUrl,
      path: "/instance/status",
      init: {
        method: "GET",
        headers: { apikey: token, instanceId: instanceName.trim() },
      },
      timeoutMs: 8000,
    });
    if (!outcome.ok) {
      return { ok: false, connected: false, state: "unreachable", error: outcome.error };
    }
    const response = outcome.response;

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
    const state = String(data.state ?? data.State ?? data.ConnectionStatus ?? "unknown");
    // `Connected` só diz que o cliente abriu o socket; o vínculo real é
    // `LoggedIn`. Sem separar os dois, a tela anuncia "conectado" no meio do
    // pareamento, antes de o celular concluir o vínculo.
    const hasLoggedInField = "LoggedIn" in data || "loggedIn" in data;
    const loggedIn = data.LoggedIn === true || data.loggedIn === true;
    const connected = hasLoggedInField
      ? loggedIn
      : data.Connected === true ||
        data.connected === true ||
        state.toLowerCase() === "open" ||
        state.toLowerCase() === "connected";

    return {
      ok: true,
      connected,
      state,
      phone: readField(data, "jid", "Jid", "phone", "Phone") ?? undefined,
      profileName:
        readField(data, "name", "Name", "profileName", "ProfileName") ?? undefined,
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

/** JSON de status tem de parecer status de instância; HTML/vazio não passam. */
function hasExpectedStatusShape(body: unknown): boolean {
  const root = asRecord(body);
  if (!root) return false;
  const data = asRecord(root.data);
  if (data) return true;
  return (
    root.instance !== undefined ||
    root.state !== undefined ||
    root.Connected !== undefined ||
    root.status !== undefined ||
    root.instanceName !== undefined ||
    root.Name !== undefined
  );
}

export type EvolutionOwnershipStatus = "valid" | "mismatch" | "unreachable";

/**
 * Confirma que o token pertence de fato à instância esperada.
 *
 * A fonte da verdade é `GET /instance/all` com a chave global: nela o par
 * `name`/`token` é o cadastro real do provedor. O token informado precisa
 * existir nessa lista e o nome precisa casar com o gravado no canal — é isso
 * que impede adotar a instância de outra igreja.
 *
 * `GET /instance/status` NÃO serve para comparar nome: a Evolution Go devolve
 * em `data.Name` o `PushName` do WhatsApp (nome do perfil), não o nome da
 * instância. Usar esse campo como identidade acusava posse inválida numa
 * instância legítima e derrubava o canal para "desconectado".
 *
 * Sem chave global (canal legado) ou se `/instance/all` estiver indisponível,
 * o status autenticado ainda prova que o token existe; nesse caso o nome não é
 * verificado. Falha de rede/5xx é "unreachable", não "mismatch": o chamador
 * não deve desconectar o canal por indisponibilidade temporária.
 */
export async function checkEvolutionInstanceOwnership({
  apiUrl,
  instanceToken,
  instanceName,
  globalApiKey,
}: {
  apiUrl: string;
  instanceToken: string;
  instanceName: string;
  globalApiKey?: string;
}): Promise<EvolutionOwnershipStatus> {
  const token = instanceToken.trim();
  const name = instanceName.trim();
  if (!token || !name) return "mismatch";
  if (globalApiKey && token === globalApiKey.trim()) return "mismatch";

  if (globalApiKey?.trim()) {
    const listed = await listEvolutionInstances({ apiUrl, globalApiKey });
    if (listed.ok) {
      const match = listed.instances.find((item) => item.token === token);
      if (!match?.name) return "mismatch";
      if (match.name.toLowerCase() !== name.toLowerCase()) {
        console.error("[evolution] token de instância com nome divergente; recusado");
        return "mismatch";
      }
    }
  }

  // O cadastro em `/instance/all` diz de quem é o token; o status autenticado
  // ainda prova que o token responde pela instância (token copiado da lista
  // não é suficiente sozinho).
  const outcome = await evolutionFetch({
    apiUrl,
    path: "/instance/status",
    init: { method: "GET", headers: { apikey: token, instanceId: name } },
    timeoutMs: 8000,
  });
  if (!outcome.ok) return "unreachable";

  if (outcome.response.status === 401 || outcome.response.status === 403) {
    return "mismatch";
  }
  if (!outcome.response.ok) return "unreachable";

  const body: unknown = await outcome.response.json().catch(() => null);
  if (!hasExpectedStatusShape(body)) return "unreachable";
  return "valid";
}

/** Atalho booleano para os fluxos que só precisam saber se pode seguir. */
export async function validateEvolutionInstanceToken({
  apiUrl,
  instanceToken,
  instanceName,
  globalApiKey,
}: {
  apiUrl: string;
  instanceToken: string;
  instanceName: string;
  globalApiKey?: string;
}): Promise<boolean> {
  return (
    (await checkEvolutionInstanceOwnership({
      apiUrl,
      instanceToken,
      instanceName,
      globalApiKey,
    })) === "valid"
  );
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
    const outcome = await evolutionFetch({
      apiUrl: baseUrl,
      path: "/instance/logout",
      init: { method: "DELETE", headers: { apikey: token } },
      timeoutMs: 10000,
    });
    if (!outcome.ok) return { ok: false, error: outcome.error };
    const response = outcome.response;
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
    const outcome = await evolutionFetch({
      apiUrl: baseUrl,
      path: `/instance/delete/${encodeURIComponent(instanceName.trim())}`,
      init: { method: "DELETE", headers: { apikey: token } },
      timeoutMs: 10000,
    });
    if (!outcome.ok) return { ok: false, error: outcome.error };
    const response = outcome.response;
    if (!response.ok && response.status !== 404) {
      return { ok: false, error: `Falha ao excluir instância (HTTP ${response.status}).` };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: lifecycleError(error, "Erro ao excluir instância.") };
  }
}
