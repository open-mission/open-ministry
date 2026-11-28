import { MODULE_KEYS, scopeRequiredError, type ModuleKey } from "@openministry/core";
import type { ResolvedIdentity } from "../types";

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const MODULE_ALIASES: Record<ModuleKey, readonly string[]> = {
  agenda: ["agenda", "events", "calendar"],
  schedules: ["schedules", "availability"],
  music: ["music", "songs"],
  announcements: ["announcements", "notifications"],
  tasks: ["tasks"],
  rehearsals: ["rehearsals"],
};

/** Derives the minimum API scope from the route; Web sessions rely on RBAC instead. */
export function scopeForRequest(method: string, path: string): string | null {
  const segments = path.split("/").filter(Boolean);
  const write = WRITE_METHODS.has(method.toUpperCase());
  const root = segments[0] ?? "";

  if (root === "platform") return "platform:admin";
  if (root === "me" || root === "permissions") return "me:read";
  if (root === "invitations") return write ? "profile:write" : "me:read";
  if (root === "onboarding") return "profile:write";
  if (root === "settings") return write ? "profile:write" : "me:read";

  for (const module of MODULE_KEYS) {
    if (MODULE_ALIASES[module].some((alias) => segments.includes(alias))) {
      return `${module}:${write ? "write" : "read"}`;
    }
  }
  return null;
}

export function assertRequestScope(identity: ResolvedIdentity, method: string, path: string): void {
  if (identity.actor.authType === "session") return;
  const scope = scopeForRequest(method, path);
  if (!scope) return;
  if (identity.actor.scopes.includes("*") || identity.actor.scopes.includes(scope)) return;
  throw scopeRequiredError(scope);
}
