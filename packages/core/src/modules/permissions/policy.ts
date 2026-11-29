import {
  getActionScope,
  isActionDelegable,
  isValidModuleAction,
  type ModuleKey,
} from "./catalog";
import { buildDefaultPermissionPolicy, getPolicyActionEnabled, type FullPermissionPolicy } from "./defaults";
import type { PermissionSnapshotInput } from "./schemas";
import {
  isDepartmentLeader,
  isImpersonating,
  isOrganizationAdmin,
  requireOrganizationId,
  type ActorContext,
} from "../../shared/actor";
import { forbiddenError, impersonationActiveError } from "../../shared/errors";
import type { PermissionRepositoryPort } from "./ports";

/** Church-level module barrier; impersonated sessions can never toggle or use gated modules. */
export async function assertModuleEnabled(
  permissions: PermissionRepositoryPort,
  actor: ActorContext,
  moduleKey: string,
): Promise<string> {
  const organizationId = requireOrganizationId(actor);
  if (isImpersonating(actor)) throw impersonationActiveError();
  if (!(await permissions.isModuleEnabled(organizationId, moduleKey))) {
    throw forbiddenError(`Module ${moduleKey} is disabled for this organization.`);
  }
  return organizationId;
}

export interface PermissionScope {
  departmentId?: string;
  eventId?: string;
  targetPersonId?: string;
}

export interface DepartmentSnapshot {
  departmentId: string;
  departmentBelongsToOrganization: boolean;
  isModuleActiveInDepartment: boolean;
  isUserMember: boolean;
  isUserLeader: boolean;
  hasActiveGrant: boolean;
}

export interface PermissionSnapshot {
  moduleKey: ModuleKey;
  action: string;
  isOrganizationModuleEnabled: boolean;
  userRole: "admin" | "member";
  userId: string;
  userPersonId?: string | null;
  scope?: PermissionScope;
  departmentContext?: DepartmentSnapshot | null;
  eventContext?: {
    eventBelongsToOrganization: boolean;
    departmentIds: string[];
    departments: DepartmentSnapshot[];
  } | null;
  userHasActiveLedMusicDepartment?: boolean;
  userHasAnyActiveDepartmentForModule?: boolean;
}

/** Faithful port of the production evaluator, without Next.js/Database coupling. */
export function evaluatePermission(
  snapshot: PermissionSnapshot,
  policy: FullPermissionPolicy = buildDefaultPermissionPolicy(),
): boolean {
  const { moduleKey, action, isOrganizationModuleEnabled, userRole } = snapshot;
  if (!isValidModuleAction(moduleKey, action)) return false;
  if (!isOrganizationModuleEnabled) return false;

  if (isOrganizationAdminLike(userRole)) {
    if (!getPolicyActionEnabled(policy, "admin", moduleKey, action)) return false;
    if (snapshot.departmentContext) {
      const dept = snapshot.departmentContext;
      if (!dept.departmentBelongsToOrganization || !dept.isModuleActiveInDepartment) return false;
    }
    if (snapshot.eventContext) {
      const event = snapshot.eventContext;
      if (!event.eventBelongsToOrganization) return false;
      if (
        event.departments.length > 0 &&
        !event.departments.some((dept) => dept.isModuleActiveInDepartment)
      ) {
        return false;
      }
    }
    return true;
  }

  const scopeType = getActionScope(moduleKey, action);
  if (scopeType === "self") {
    if (
      snapshot.scope?.targetPersonId &&
      snapshot.userPersonId &&
      snapshot.scope.targetPersonId !== snapshot.userPersonId
    ) {
      return false;
    }
    return getPolicyActionEnabled(policy, "member", moduleKey, action);
  }

  if (moduleKey === "music" && action === "createSong") {
    if (!snapshot.userHasActiveLedMusicDepartment) return false;
    return getPolicyActionEnabled(policy, "leader", moduleKey, action);
  }
  if (moduleKey === "music") {
    return getPolicyActionEnabled(policy, "member", moduleKey, action);
  }

  if (snapshot.departmentContext) {
    return evaluateDepartment(snapshot, snapshot.departmentContext, policy);
  }
  if (snapshot.eventContext) {
    return evaluateEvent(snapshot, policy);
  }
  if (action === "read") {
    if (!snapshot.userHasAnyActiveDepartmentForModule) return false;
    return getPolicyActionEnabled(policy, "member", moduleKey, "read");
  }
  return getPolicyActionEnabled(policy, "member", moduleKey, action);
}

const isOrganizationAdminLike = (role: "admin" | "member"): boolean => role === "admin";

function evaluateDepartment(
  snapshot: PermissionSnapshot,
  dept: DepartmentSnapshot,
  policy: FullPermissionPolicy,
): boolean {
  if (!dept.departmentBelongsToOrganization || !dept.isModuleActiveInDepartment) return false;
  if (dept.hasActiveGrant && dept.isUserMember) return true;
  if (!dept.isUserMember) return false;
  const role = dept.isUserLeader ? "leader" : "member";
  return getPolicyActionEnabled(policy, role, snapshot.moduleKey, snapshot.action);
}

function evaluateEvent(snapshot: PermissionSnapshot, policy: FullPermissionPolicy): boolean {
  const event = snapshot.eventContext;
  if (!event || !event.eventBelongsToOrganization) return false;
  if (event.departmentIds.length === 0) {
    return getPolicyActionEnabled(policy, "member", snapshot.moduleKey, snapshot.action);
  }
  const elevated = event.departments.some(
    (dept) =>
      dept.isModuleActiveInDepartment &&
      dept.isUserMember &&
      ((dept.isUserLeader &&
        getPolicyActionEnabled(policy, "leader", snapshot.moduleKey, snapshot.action)) ||
        dept.hasActiveGrant),
  );
  if (elevated) return true;
  const memberInActiveDepartment = event.departments.some(
    (dept) => dept.isModuleActiveInDepartment && dept.isUserMember,
  );
  return memberInActiveDepartment
    ? getPolicyActionEnabled(policy, "member", snapshot.moduleKey, snapshot.action)
    : false;
}

export interface DepartmentAccess {
  isAdmin: boolean;
  isLeader: boolean;
  isMember: boolean;
}

export const canManageDepartment = (access: DepartmentAccess): boolean =>
  access.isAdmin || access.isLeader;

export const canManageLeaders = (access: DepartmentAccess): boolean => access.isAdmin;

export function canDelegateRolePermission(
  actor: ActorContext,
  module: string,
  action: string,
  role: "admin" | "leader" | "member",
): boolean {
  if (!isOrganizationAdmin(actor)) return false;
  if (role === "admin") return true;
  return isActionDelegable(module, action);
}

export function actorDepartmentAccess(actor: ActorContext, departmentId: string): DepartmentAccess {
  return {
    isAdmin: isOrganizationAdmin(actor),
    isLeader: isDepartmentLeader(actor, departmentId),
    isMember: actor.departmentIds.includes(departmentId),
  };
}

export type { PermissionSnapshotInput };
