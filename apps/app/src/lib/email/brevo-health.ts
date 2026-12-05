/**
 * Prova de acesso de envio do Brevo sem enviar e-mail.
 *
 * A API v3 não tem endpoint de "ping" por permissão: `GET /v3/account` exige a
 * permissão de leitura da conta, que chaves restritas (só transacional) não
 * têm — era isso que marcava a integração como 403 em produção mesmo com o
 * envio funcionando.
 *
 * `POST /v3/smtp/email` com corpo vazio autentica a chave e para na validação
 * do payload (`sender is missing`). Um 400 aqui significa "autorizado a
 * enviar"; 401/403 é credencial/permissão; 5xx é indisponibilidade.
 */
export type BrevoSendAccessResult =
  | { ok: true; latencyMs: number }
  | { ok: false; status: number | null; error: string; latencyMs: number };

export async function checkBrevoSendAccess(
  apiKey: string,
  options: { timeoutMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<BrevoSendAccessResult> {
  const startedAt = Date.now();
  const timeoutMs = options.timeoutMs ?? 8000;
  const fetchImpl = options.fetchImpl ?? fetch;

  try {
    const response = await fetchImpl("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: "{}",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const latencyMs = Date.now() - startedAt;
    const data = (await response.json().catch(() => null)) as {
      message?: string;
      code?: string;
    } | null;

    // 2xx não acontece com corpo vazio; 400 é a validação esperada depois de
    // a chave ser aceita. Ambos provam acesso ao envio.
    if (response.ok || response.status === 400) {
      return { ok: true, latencyMs };
    }

    const message =
      data?.message ||
      data?.code ||
      `HTTP ${response.status}`;
    return { ok: false, status: response.status, error: message, latencyMs };
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    const message =
      error instanceof Error && error.name === "TimeoutError"
        ? "Tempo esgotado ao contatar o Brevo."
        : "Não foi possível conectar ao Brevo. Tente novamente.";
    return { ok: false, status: null, error: message, latencyMs };
  }
}
