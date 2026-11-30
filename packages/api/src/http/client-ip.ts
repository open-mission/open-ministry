const IPV4_REGEX =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const IPV6_REGEX = /^[0-9a-f:]+$/i;

function normalizeIp(raw: string | null): string | null {
  if (!raw || raw.length > 256) return null;

  for (const part of raw.split(",")) {
    const candidate = part.trim().replace(/^\[|\]$/g, "");
    if (!candidate || candidate.length > 45) continue;
    if (IPV4_REGEX.test(candidate)) return candidate;
    if (candidate.includes(":") && IPV6_REGEX.test(candidate)) {
      return candidate.toLowerCase();
    }
  }

  return null;
}

/**
 * Extracts a validated client IP from trusted edge headers, ignoring client-controlled
 * `cf-connecting-ip` on non-Cloudflare hosts and collapsing missing headers to `"unknown"`.
 */
export function extractClientIp(headers: Headers): string {
  return (
    normalizeIp(headers.get("x-vercel-forwarded-for")) ??
    normalizeIp(headers.get("x-real-ip")) ??
    normalizeIp(headers.get("x-forwarded-for")) ??
    "unknown"
  );
}
