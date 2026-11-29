import type { ImpersonationCookie } from "@openministry/core";

/** Only used by the host adapter to write an HttpOnly cookie — never part of a JSON body. */
export function serializeSessionCookie(cookie: ImpersonationCookie): string {
  return [
    `${cookie.name}=${encodeURIComponent(cookie.value)}`,
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    `Path=${cookie.path}`,
    `Expires=${cookie.expires.toUTCString()}`,
  ].join("; ");
}
