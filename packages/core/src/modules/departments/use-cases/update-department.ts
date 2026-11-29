import { notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanManageDepartment } from "../policy";
import type { DepartmentInput } from "../schemas";
import type { DepartmentDeps } from "./types";

export async function updateDepartment(
  deps: DepartmentDeps,
  actor: ActorContext,
  departmentId: string,
  input: DepartmentInput,
) {
  assertCanManageDepartment(actor, departmentId);
  const organizationId = requireOrganizationId(actor);
  const current = await deps.departments.findById(organizationId, departmentId);
  if (!current) throw notFoundError("Department");
  const updated = await deps.departments.update(organizationId, departmentId, input);
  await deps.audit.record({
    action: "departments.updated",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "department",
    targetId: departmentId,
    summary: `Updated ministry ${updated.name}.`,
    organizationId,
  });
  return updated;
}
