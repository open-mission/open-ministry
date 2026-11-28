export const MODULE_KEYS = [
  "agenda",
  "schedules",
  "music",
  "announcements",
  "tasks",
  "rehearsals",
] as const;
export type ModuleKey = (typeof MODULE_KEYS)[number];

export const PERMISSION_ROLES = ["admin", "leader", "member"] as const;
export type PermissionRole = (typeof PERMISSION_ROLES)[number];

export const ACTION_SCOPES = ["organization", "department", "self"] as const;
export type ActionScope = (typeof ACTION_SCOPES)[number];

export interface ActionDefinition {
  readonly key: string;
  readonly module: ModuleKey;
  readonly scope: ActionScope;
  readonly delegable: boolean;
}

type ActionTuple = readonly [key: string, scope: ActionScope, delegable: boolean];

/** Compact mirror of the production catalog: key, scope and delegability are preserved verbatim. */
const ACTION_TABLE: Record<ModuleKey, readonly ActionTuple[]> = {
  agenda: [
    ["read", "organization", false],
    ["createEvent", "department", true],
    ["updateEvent", "department", true],
    ["deleteEvent", "department", true],
  ],
  schedules: [
    ["read", "organization", false],
    ["assign", "department", true],
    ["editPlan", "department", true],
    ["manageTemplates", "organization", false],
    ["manageOwnAvailability", "self", false],
  ],
  music: [
    ["read", "organization", false],
    ["createSong", "organization", false],
    ["updateSong", "organization", false],
    ["deleteSong", "organization", false],
  ],
  announcements: [
    ["read", "organization", false],
    ["sendDepartment", "department", true],
    ["sendPerson", "department", true],
    ["sendAll", "organization", false],
    ["retryDelivery", "organization", false],
  ],
  tasks: [
    ["read", "organization", false],
    ["createPersonal", "self", false],
    ["createDepartment", "department", true],
    ["createOrganization", "organization", false],
    ["update", "department", true],
    ["delete", "department", true],
  ],
  rehearsals: [
    ["read", "department", false],
    ["createRehearsal", "department", true],
    ["updateRehearsal", "department", true],
    ["deleteRehearsal", "department", true],
    ["manageAlerts", "department", true],
  ],
};

export const PERMISSION_ACTIONS: readonly ActionDefinition[] = MODULE_KEYS.flatMap((module) =>
  ACTION_TABLE[module].map(([key, scope, delegable]) => ({ key, module, scope, delegable })),
);

export const ACTION_KEYS: Record<ModuleKey, readonly string[]> = Object.fromEntries(
  MODULE_KEYS.map((module) => [module, ACTION_TABLE[module].map(([key]) => key)]),
) as unknown as Record<ModuleKey, readonly string[]>;

export const isValidModule = (key: string): key is ModuleKey =>
  (MODULE_KEYS as readonly string[]).includes(key);

export function findAction(module: string, action: string): ActionDefinition | null {
  if (!isValidModule(module)) return null;
  return (
    PERMISSION_ACTIONS.find((candidate) => candidate.module === module && candidate.key === action) ??
    null
  );
}

export const isValidModuleAction = (module: string, action: string): boolean =>
  findAction(module, action) !== null;

export const isActionDelegable = (module: string, action: string): boolean =>
  findAction(module, action)?.delegable ?? false;

export const getActionScope = (module: string, action: string): ActionScope | null =>
  findAction(module, action)?.scope ?? null;
