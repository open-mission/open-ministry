import { requireNotImpersonating, requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { forbiddenError } from "../../../shared/errors";
import type { DepartmentInput } from "../schemas";
import type { DepartmentDeps } from "./types";

export async function createDepartment(
  deps: DepartmentDeps,
  actor: ActorContext,
  input: DepartmentInput,
) {
  requireNotImpersonating(actor);
  const organizationId = requireOrganizationId(actor);
  if (actor.role !== "owner" && actor.role !== "admin") {
    throw forbiddenError("Only church administrators can create ministries.");
  }
  const department = await deps.departments.create(organizationId, input);
  await deps.audit.record({
    action: "departments.created",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "department",
    targetId: department.id,
    summary: `Created ministry ${department.name}.`,
    organizationId,
  });
  return department;
}
