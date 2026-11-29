import {
  isImpersonating,
  isOrganizationAdmin,
  requireNotImpersonating,
  type ActorContext,
} from "../../shared/actor";
import { forbiddenError } from "../../shared/errors";

export interface DepartmentManagementAccess {
  readonly isAdmin: boolean;
  readonly isLeader: boolean;
  readonly isMember: boolean;
}

export function departmentAccess(actor: ActorContext, departmentId: string): DepartmentManagementAccess {
  return {
    isAdmin: isOrganizationAdmin(actor),
    isLeader: actor.ledDepartmentIds.includes(departmentId),
    isMember: actor.departmentIds.includes(departmentId),
  };
}

export const canManageDepartmentAccess = (access: DepartmentManagementAccess): boolean =>
  access.isAdmin || access.isLeader;

export function assertCanManageDepartment(actor: ActorContext, departmentId: string): void {
  requireNotImpersonating(actor);
  if (!canManageDepartmentAccess(departmentAccess(actor, departmentId))) {
    throw forbiddenError("Only administrators and department leaders can manage this ministry.");
  }
}

export function assertCanManageLeaders(actor: ActorContext): void {
  requireNotImpersonating(actor);
  if (!isOrganizationAdmin(actor)) {
    throw forbiddenError("Only administrators can assign department leaders.");
  }
}

/** Experience levels are private to leaders/admins, except for the member's own level. */
export function canViewExperience(
  actor: ActorContext,
  departmentId: string,
  targetPersonId: string,
): boolean {
  const access = departmentAccess(actor, departmentId);
  return access.isAdmin || access.isLeader || actor.personId === targetPersonId;
}

export function assertCanEditExperience(actor: ActorContext, departmentId: string): void {
  assertCanManageDepartment(actor, departmentId);
}

export const canToggleRehearsals = (actor: ActorContext, departmentId: string): boolean =>
  !isImpersonating(actor) && canManageDepartmentAccess(departmentAccess(actor, departmentId));
