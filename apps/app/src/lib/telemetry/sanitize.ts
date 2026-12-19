export type LogAttributes = Record<string, string | number | boolean>;

const SENSITIVE_KEYS_REGEX =
  /pass(word|phrase)?|secret|token|api[_-]?key|auth(orization)?|credit[_-]?card|cvv|cookie|session/i;
const PII_KEYS_REGEX =
  /^(?:email|target_?email|user_?email|inviter_?email|phone|whatsapp|mobile|cpf|rg|birthday|birth_?date|username|user_?name|full_?name|person_?name|inviter_?name|sender_?name|recipient_?name|notes)$/i;

export function isSensitiveOrPiiKey(key: string): boolean {
  return SENSITIVE_KEYS_REGEX.test(key) || PII_KEYS_REGEX.test(key);
}

export function sanitizeTelemetryText(text: string): string {
  return text
    .replace(/(\bparams:\s*)([^\n]+)/gi, "$1[REDACTED]")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[REDACTED_EMAIL]")
    .replace(/\bBearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]");
}

export function sanitizeLogAttributes(
  context?: Record<string, unknown>,
): LogAttributes {
  if (!context || typeof context !== "object") return {};

  const sanitized: LogAttributes = {};
  for (const [key, value] of Object.entries(context)) {
    if (value === undefined || value === null) continue;
    if (isSensitiveOrPiiKey(key)) {
      sanitized[key] = "[REDACTED]";
    } else if (typeof value === "string") {
      sanitized[key] = sanitizeTelemetryText(value);
    } else if (typeof value === "number" || typeof value === "boolean") {
      sanitized[key] = value;
    } else if (value instanceof Date) {
      sanitized[key] = value.toISOString();
    } else if (value instanceof Error) {
      sanitized[key] = sanitizeTelemetryText(`${value.name}: ${value.message}`);
    } else {
      // Arbitrary request bodies can contain nested credentials or pastoral data.
      sanitized[key] = "[OMITTED]";
    }
  }
  return sanitized;
}
