import { assertEvolutionUrlResolvedSafe, parseEvolutionApiUrl } from "./url-safety";

/**
 * Único ponto de saída HTTP para a API da Evolution.
 *
 * TOCTOU conhecido: `assertEvolutionUrlResolvedSafe` resolve o host e o
 * `fetch` resolve de novo, então existe uma janela de DNS rebinding entre as
 * duas consultas. O runtime atual (fetch do Next/Bun) não expõe conector com
 * `lookup`/dispatcher para pinar o IP resolvido, e trocar por `node:https`
 * quebraria o bundle. Mitigações aplicadas: revalidação a cada chamada (não
 * só no save), `redirect: "error"`, bloqueio de faixas privadas/loopback/
 * metadata e de IPv6 64:ff9b::/96 e 2002::/16. Fechar de vez exige egress
 * allowlist ou conector com IP pinado — registrado como pendência.
 *
 * Toda chamada (list/create/connect/qr/status/logout/delete/health/mensagens)
 * revalida a URL imediatamente antes de conectar: o `parseEvolutionApiUrl`
 * barra hosts internos literais e `assertEvolutionUrlResolvedSafe` repete a
 * resolução DNS no momento do uso, o que cobre DNS rebinding entre o save da
 * configuração e o fetch. `redirect: "error"` impede SSRF por redirect.
 */
export type EvolutionFetchOutcome =
  | { ok: true; response: Response }
  | { ok: false; reason: "config" | "blocked_host" | "network"; error: string };

export function describeEvolutionNetworkError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.name === "TimeoutError") {
    return "Tempo esgotado ao contatar o servidor Evolution.";
  }
  return fallback;
}

export async function evolutionFetch({
  apiUrl,
  path,
  init,
  timeoutMs = 12000,
}: {
  apiUrl: string;
  /** Caminho iniciado por `/`, ex.: `/instance/status`. */
  path: string;
  init?: Omit<RequestInit, "redirect" | "signal" | "cache">;
  timeoutMs?: number;
}): Promise<EvolutionFetchOutcome> {
  const baseUrl = parseEvolutionApiUrl(apiUrl);
  if (!baseUrl) {
    return { ok: false, reason: "config", error: "Configuração da Evolution incompleta." };
  }

  const target = `${baseUrl}${path}`;
  if (!(await assertEvolutionUrlResolvedSafe(new URL(target)))) {
    console.error(`[evolution] host bloqueado no runtime para ${path}`);
    return { ok: false, reason: "blocked_host", error: "Host da API não permitido." };
  }

  try {
    const response = await fetch(target, {
      ...init,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    return { ok: true, response };
  } catch (error) {
    return {
      ok: false,
      reason: "network",
      error: describeEvolutionNetworkError(error, "Não foi possível contatar o servidor Evolution."),
    };
  }
}