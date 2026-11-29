import { notFoundError } from "../../../shared/errors";
import {
  isOrganizationAdmin,
  requireNotImpersonating,
  requireOrganizationId,
  type ActorContext,
} from "../../../shared/actor";
import type { DepartmentDeps } from "./types";

export async function deleteDepartment(
  deps: DepartmentDeps,
  actor: ActorContext,
  departmentId: string,
) {
  requireNotImpersonating(actor);
  const organizationId = requireOrganizationId(actor);
  if (!isOrganizationAdmin(actor)) {
    throw notFoundError("Department");
  }
  const department = await deps.departments.findById(organizationId, departmentId);
  if (!department) throw notFoundError("Department");
  await deps.departments.remove(organizationId, departmentId);
  await deps.audit.record({
    action: "departments.deleted",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "department",
    targetId: departmentId,
    summary: `Deleted ministry ${department.name}.`,
    organizationId,
  });
  return { id: departmentId };
}
