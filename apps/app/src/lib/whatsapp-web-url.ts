/**
 * Allowlist compartilhada (servidor + cliente) para o link de login por
 * passkey do WhatsApp Web. Só aceitamos o próprio WhatsApp Web: qualquer outro
 * host pode ser phishing com aparência de "Abrir WhatsApp Web".
 *
 * Sem dependências de Node para poder rodar também no bundle do cliente.
 */
const ALLOWED_HOSTS = new Set(["web.whatsapp.com"]);
const ALLOWED_SUFFIX = ".whatsapp.com";
const MAX_URL_LENGTH = 2048;

export function sanitizeWhatsAppWebUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw || raw.length > MAX_URL_LENGTH) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    // credenciais embutidas (`https://user@web.whatsapp.com`) mudam o host real.
    if (parsed.username || parsed.password) return null;
    // Porta arbitrária não muda o host, mas não faz parte do fluxo real.
    if (parsed.port && parsed.port !== "443") return null;
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    if (!ALLOWED_HOSTS.has(host) && !host.endsWith(ALLOWED_SUFFIX)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}