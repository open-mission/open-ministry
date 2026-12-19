import {
  MODULE_KEYS,
  forbiddenError,
  scopeRequiredError,
  type ModuleKey,
} from "@openministry/core";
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

/** Works with both the embedded Next path (`/api/v1/...`) and the router-local path (`/me`). */
export function normalizeApiPath(path: string): string {
  return path.replace(/^\/(?:api\/)?v1(?=\/|$)/, "") || "/";
}

/** Derives the minimum API scope from the route; Web sessions rely on RBAC instead. */
export function scopeForRequest(method: string, path: string): string | null {
  const segments = normalizeApiPath(path).split("/").filter(Boolean);
  const write = WRITE_METHODS.has(method.toUpperCase());
  const root = segments[0] ?? "";

  if (root === "platform") return "platform:admin";
  if (root === "me" && segments[1] === "context") return "profile:write";
  if (root === "me" || root === "permissions") return "me:read";
  if (root === "invitations") return write ? "profile:write" : "me:read";
  if (root === "onboarding") return "profile:write";
  if (root === "settings") return write ? "profile:write" : "me:read";
  if (root === "offline-data") return "me:read";
  if (root === "people") return write ? "people:write" : "people:read";
  if (root === "departments" && segments[2] === "rehearsals") {
    return write ? "rehearsals:write" : "rehearsals:read";
  }
  if (root === "departments") return write ? "departments:write" : "departments:read";
  if (root === "availability") return write ? "availability:write" : "availability:read";
  if (root === "events" && segments.length === 3 && segments[2] === "preview") {
    return write ? "events:write" : "events:read";
  }
  if (root === "events" || root === "calendar") return write ? "events:write" : "events:read";
  if (root === "schedules") return write ? "schedules:write" : "schedules:read";
  if (root === "plans" || root === "share") return write ? "plans:write" : "plans:read";
  if (root === "rehearsals") return write ? "rehearsals:write" : "rehearsals:read";
  // Transposition is a pure calculation — no persistence, so read scope is enough.
  if (root === "songs" && segments[2] === "transpose") return "music:read";
  if (root === "songs") return write ? "music:write" : "music:read";
  if (
    root === "notifications" ||
    root === "announcements" ||
    root === "communication"
  ) {
    return write ? "communication:write" : "communication:read";
  }
  if (root === "tasks") return write ? "tasks:write" : "tasks:read";
  if (root === "bible") return "bible:read";
  if (root === "jobs") return write ? "jobs:write" : "jobs:read";
  if (root === "media") return write ? "media:write" : "media:read";

  for (const module of MODULE_KEYS) {
    if (MODULE_ALIASES[module].some((alias) => segments.includes(alias))) {
      return `${module}:${write ? "write" : "read"}`;
    }
  }
  return null;
}

/** Fail-closed: non-session callers without a mapped scope are denied. */
export function assertRequestScope(identity: ResolvedIdentity, method: string, path: string): void {
  if (identity.actor.authType === "session") return;
  const scope = scopeForRequest(method, path);
  if (!scope) throw forbiddenError("Route has no explicit API scope; access denied.");
  if (identity.actor.scopes.includes("*") || identity.actor.scopes.includes(scope)) return;
  throw scopeRequiredError(scope);
}
