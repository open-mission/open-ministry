import {
  isOrganizationAdmin,
  requireNotImpersonating,
  requireOrganizationId,
  type ActorContext,
} from "../../shared/actor";
import { forbiddenError } from "../../shared/errors";
import { assertModuleEnabled } from "../permissions/policy";
import type { PermissionRepositoryPort } from "../permissions/ports";
import type { DepartmentRepositoryPort } from "../departments/ports";

/** Rehearsals are opt-in: church module AND department module must be enabled. */
export async function assertRehearsalsEnabled(
  deps: {
    permissions: PermissionRepositoryPort;
    departments: DepartmentRepositoryPort;
  },
  actor: ActorContext,
  departmentId: string,
): Promise<string> {
  const organizationId = requireOrganizationId(actor);
  requireNotImpersonating(actor);
  await assertModuleEnabled(deps.permissions, actor, "rehearsals");
  const modules = await deps.departments.listModules(organizationId, departmentId);
  if (!modules.some((module) => module.moduleKey === "rehearsals" && module.enabled)) {
    throw forbiddenError("Rehearsals are not enabled for this department.");
  }
  return organizationId;
}

export function assertCanReadRehearsalDepartment(actor: ActorContext, departmentId: string): void {
  if (isOrganizationAdmin(actor)) return;
  if (actor.ledDepartmentIds.includes(departmentId) || actor.departmentIds.includes(departmentId)) {
    return;
  }
  throw forbiddenError("You do not belong to this department.");
}

export function assertCanManageRehearsal(actor: ActorContext, departmentId: string): void {
  requireNotImpersonating(actor);
  if (!isOrganizationAdmin(actor) && !actor.ledDepartmentIds.includes(departmentId)) {
    throw forbiddenError("Only administrators and department leaders can manage rehearsals.");
  }
}
