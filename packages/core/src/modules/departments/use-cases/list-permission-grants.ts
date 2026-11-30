import {
  isOrganizationAdmin,
  requireOrganizationId,
  requireScope,
  type ActorContext,
} from "../../../shared/actor";
import { forbiddenError, notFoundError } from "../../../shared/errors";
import type { DepartmentGrantRecord } from "../ports";
import type { DepartmentDeps } from "./types";

/**
 * Concessões de permissão de um departamento. Admin vê qualquer departamento;
 * líderes só os que lideram; membros não veem.
 */
export async function listDepartmentPermissionGrants(
  deps: DepartmentDeps,
  actor: ActorContext,
  departmentId: string,
): Promise<readonly DepartmentGrantRecord[]> {
  requireScope(actor, "departments:read");
  const organizationId = requireOrganizationId(actor);
  const department = await deps.departments.findById(organizationId, departmentId);
  if (!department) throw notFoundError("Department");
  const isAdmin = isOrganizationAdmin(actor);
  if (!isAdmin && !actor.ledDepartmentIds.includes(departmentId)) {
    throw forbiddenError("Only administrators or the department leader can list these grants.");
  }
  return deps.departments.listPermissionGrants(organizationId, departmentId);
}
