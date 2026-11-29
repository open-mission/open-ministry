import { MODULE_KEYS, type ModuleKey } from "./catalog";

export const PLATFORM_STATEMENTS = [
  "access",
  "manage-integrations",
  "manage-plans",
  "manage-organizations",
  "manage-operators",
  "read-audit",
] as const;
export type PlatformStatement = (typeof PLATFORM_STATEMENTS)[number];

export const PLATFORM_ROLES = ["super_admin", "admin", "user"] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

const ALL_STATEMENTS: readonly PlatformStatement[] = PLATFORM_STATEMENTS;
const ROLE_STATEMENTS: Record<PlatformRole, readonly PlatformStatement[]> = {
  super_admin: ALL_STATEMENTS,
  admin: [],
  user: [],
};

/** Platform roles are orthogonal to church roles: `admin` may impersonate but has zero platform access. */
export function canUsePlatformStatement(role: PlatformRole, statement: PlatformStatement): boolean {
  if (role === "super_admin") return true;
  return ROLE_STATEMENTS[role].includes(statement);
}

export const canImpersonate = (role: PlatformRole): boolean => role === "super_admin" || role === "admin";

/** Domains outside the legacy RBAC catalog — API scopes only, catalog stays untouched. */
export const MINISTERIAL_MODULE_KEYS = [
  "people",
  "departments",
  "availability",
  "events",
  "plans",
  "communication",
  "tasks",
  "bible",
  "jobs",
  "media",
] as const;
export type MinisterialModuleKey = (typeof MINISTERIAL_MODULE_KEYS)[number];
export type ApiModuleKey = ModuleKey | MinisterialModuleKey;
export const API_MODULE_KEYS: readonly ApiModuleKey[] = [
  ...MODULE_KEYS,
  ...MINISTERIAL_MODULE_KEYS,
];

/** API scopes for Bearer/MCP callers. RBAC is always evaluated in addition to scopes. */
export const API_SCOPES = [
  ...API_MODULE_KEYS.flatMap((module) => [`${module}:read`, `${module}:write`] as const),
  "me:read",
  "profile:write",
  "platform:admin",
] as const;
export type ApiScope = (typeof API_SCOPES)[number];

export const isApiScope = (scope: string): scope is ApiScope =>
  (API_SCOPES as readonly string[]).includes(scope);

export const scopesForPlatformRole = (role: PlatformRole): readonly ApiScope[] =>
  role === "super_admin" ? ["platform:admin"] : [];

export const requiredScopeForAction = (module: ApiModuleKey, action: string): ApiScope =>
  action === "read" ? `${module}:read` : `${module}:write`;

/** Platform scopes are never granted by a church role, not even owner/admin. */
export function scopesForChurchRole(role: "owner" | "admin" | "member"): readonly ApiScope[] {
  if (role === "owner" || role === "admin") {
    return API_SCOPES.filter((scope) => scope !== "platform:admin");
  }
  return [
    ...API_MODULE_KEYS.map((module) => `${module}:read` as const),
    "me:read",
    "profile:write",
    "tasks:write",
    "schedules:write",
    "availability:write",
  ];
}
