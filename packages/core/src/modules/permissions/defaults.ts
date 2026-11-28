import { ACTION_KEYS, MODULE_KEYS, type ModuleKey, type PermissionRole } from "./catalog";

export type RoleModulePolicy = Record<string, boolean>;
export type RolePermissionPolicy = Record<ModuleKey, RoleModulePolicy>;
export type FullPermissionPolicy = Record<PermissionRole, RolePermissionPolicy>;

/** Only the denied actions are listed; every catalogued action defaults to allowed. */
const DENIED: Record<PermissionRole, Partial<Record<ModuleKey, readonly string[]>>> = {
  admin: {},
  leader: {
    schedules: ["manageTemplates"],
    music: ["updateSong", "deleteSong"],
    announcements: ["sendAll", "retryDelivery"],
    tasks: ["createOrganization"],
  },
  member: {
    agenda: ["createEvent", "updateEvent", "deleteEvent"],
    schedules: ["assign", "editPlan", "manageTemplates"],
    music: ["createSong", "updateSong", "deleteSong"],
    announcements: ["sendDepartment", "sendPerson", "sendAll", "retryDelivery"],
    tasks: ["createDepartment", "createOrganization"],
    rehearsals: ["createRehearsal", "updateRehearsal", "deleteRehearsal", "manageAlerts"],
  },
};

const ROLES: readonly PermissionRole[] = ["admin", "leader", "member"];

export function buildDefaultPermissionPolicy(): FullPermissionPolicy {
  return Object.fromEntries(
    ROLES.map((role) => [
      role,
      Object.fromEntries(
        MODULE_KEYS.map((module) => [
          module,
          Object.fromEntries(
            ACTION_KEYS[module].map((action) => [action, !DENIED[role][module]?.includes(action)]),
          ),
        ]),
      ),
    ]),
  ) as FullPermissionPolicy;
}

export function getPolicyActionEnabled(
  policy: FullPermissionPolicy,
  role: PermissionRole,
  module: ModuleKey,
  action: string,
): boolean {
  return policy[role]?.[module]?.[action] ?? false;
}
