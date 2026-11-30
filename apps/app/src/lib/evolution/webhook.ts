import { evolutionFetch } from "./http";
import {
  resolveEvolutionInstanceToken,
  type EvolutionConfig,
} from "./messaging";

/** Registro do webhook da instância na Evolution. */
export async function configureEvolutionWebhook({
  config,
  webhookUrl,
}: {
  config: EvolutionConfig;
  webhookUrl: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!config.apiUrl || !config.apiKey || !config.instanceName) {
    return { ok: false, error: "Configurações da Evolution API incompletas." };
  }

  let effectiveToken = config.apiKey.trim();
  const trimmedName = config.instanceName.trim();

  try {
    const resolved = await resolveEvolutionInstanceToken(config);
    if (resolved.instance?.effectiveToken) {
      effectiveToken = resolved.instance.effectiveToken;
    }

    const payload = {
      enabled: true,
      url: webhookUrl,
      webhook_by_events: false,
      webhookByEvents: false,
      webhookUrl,
      events: [
        "MESSAGES_UPSERT",
        "MESSAGES_UPDATE",
        "SEND_MESSAGE",
        "CONNECTION_UPDATE",
      ],
      subscribe: ["ALL"],
      immediate: true,
    };

    // 1. Try /webhook/set/{instanceName}
    try {
      const setOutcome = await evolutionFetch({
        apiUrl: config.apiUrl,
        path: `/webhook/set/${encodeURIComponent(trimmedName)}`,
        init: {
          method: "POST",
          headers: {
            apikey: effectiveToken,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
        timeoutMs: 8000,
      });

      if (setOutcome.ok && setOutcome.response.ok) {
        return { ok: true };
      }
    } catch {
      // Proceed to fallback
    }

    // 2. Try /instance/connect fallback (for pure Evolution Go instance connect)
    try {
      const connectOutcome = await evolutionFetch({
        apiUrl: config.apiUrl,
        path: "/instance/connect",
        init: {
          method: "POST",
          headers: {
            apikey: effectiveToken,
            "Content-Type": "application/json",
            instanceId: trimmedName,
          },
          body: JSON.stringify({
            webhookUrl,
            subscribe: ["ALL"],
            immediate: true,
          }),
        },
        timeoutMs: 8000,
      });

      if (connectOutcome.ok && connectOutcome.response.ok) {
        return { ok: true };
      }
    } catch {
      // Fallback
    }

    // 3. Try Node.js Evolution endpoint format
    const nodeOutcome = await evolutionFetch({
      apiUrl: config.apiUrl,
      path: `/webhook/set/${encodeURIComponent(trimmedName)}`,
      init: {
        method: "POST",
        headers: {
          apikey: config.apiKey.trim(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          webhook: {
            enabled: true,
            url: webhookUrl,
            byEvents: false,
            base64: false,
            events: [
              "MESSAGES_UPSERT",
              "MESSAGES_UPDATE",
              "SEND_MESSAGE",
              "CONNECTION_UPDATE",
            ],
          },
        }),
      },
      timeoutMs: 8000,
    });

    if (!nodeOutcome.ok) {
      return { ok: false, error: "Não foi possível registrar o webhook no servidor Evolution." };
    }
    const nodeRes = nodeOutcome.response;

    if (nodeRes.ok) {
      return { ok: true };
    }

    // Corpo do upstream fica só no log interno (pode conter dados internos).
    const errText = await nodeRes.text().catch(() => "");
    if (errText) console.error(`[evolution] webhook set HTTP ${nodeRes.status}: ${errText.slice(0, 200)}`);
    return {
      ok: false,
      error: `Não foi possível registrar o webhook no servidor Evolution (HTTP ${nodeRes.status}).`,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Erro desconhecido";
    return {
      ok: false,
      error: `Erro ao conectar com servidor Evolution para registrar webhook: ${msg}`,
    };
  }
}
