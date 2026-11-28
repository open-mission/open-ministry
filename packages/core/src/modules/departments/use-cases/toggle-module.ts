import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertModuleEnabled } from "../../permissions/policy";
import { assertCanManageDepartment } from "../policy";
import type { DepartmentModuleInput } from "../schemas";
import type { DepartmentDeps } from "./types";

/** The "has rehearsals?" toggle is department_module(module_key='rehearsals'). */
export async function setDepartmentModule(
  deps: DepartmentDeps,
  actor: ActorContext,
  departmentId: string,
  input: DepartmentModuleInput,
) {
  assertCanManageDepartment(actor, departmentId);
  const organizationId = requireOrganizationId(actor);
  if (input.enabled && input.moduleKey === "rehearsals") {
    await assertModuleEnabled(deps.permissions, actor, "rehearsals");
  }
  await deps.departments.setModule(organizationId, departmentId, input.moduleKey, input.enabled);
  await deps.audit.record({
    action: "departments.module_toggled",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "department",
    targetId: departmentId,
    summary: `Module ${input.moduleKey} ${input.enabled ? "enabled" : "disabled"}.`,
    organizationId,
    metadata: { moduleKey: input.moduleKey, enabled: input.enabled },
  });
  return { departmentId, ...input };
}
