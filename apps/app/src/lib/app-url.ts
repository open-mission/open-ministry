/**
 * Resolves the public URL of the current deployment.
 *
 * - Local development: `BETTER_AUTH_URL` (http://localhost:3000).
 * - Vercel Production: `BETTER_AUTH_URL` (the canonical alias).
 * - Vercel Preview: develop uses the stable Google OAuth callback domain.
 *   Other branches keep their own deployment URL for Better Auth and JWKS.
 */
export function getAppBaseUrl(): string {
  const vercelUrl = process.env.VERCEL_URL;

  if (
    process.env.VERCEL_ENV === "preview" &&
    process.env.VERCEL_GIT_COMMIT_REF === "develop"
  ) {
    return "https://staging.openministry.online";
  }

  if (process.env.VERCEL_ENV === "preview" && vercelUrl) {
    return `https://${vercelUrl}`;
  }

  if (process.env.BETTER_AUTH_URL) {
    return process.env.BETTER_AUTH_URL.replace(/\/$/, "");
  }

  if (vercelUrl) {
    return `https://${vercelUrl}`;
  }

  return "http://localhost:3000";
}
