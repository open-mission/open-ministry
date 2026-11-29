import { notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanManageDepartment } from "../policy";
import type { DepartmentDeps } from "./types";

export async function addDepartmentMember(
  deps: DepartmentDeps,
  actor: ActorContext,
  departmentId: string,
  personId: string,
  isLeader: boolean,
) {
  assertCanManageDepartment(actor, departmentId);
  if (isLeader && actor.role !== "owner" && actor.role !== "admin") {
    throw notFoundError("Leader assignment");
  }
  const organizationId = requireOrganizationId(actor);
  const department = await deps.departments.findById(organizationId, departmentId);
  if (!department) throw notFoundError("Department");
  await deps.departments.addMember(organizationId, departmentId, personId, isLeader);
  await deps.audit.record({
    action: "departments.member_added",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "department",
    targetId: departmentId,
    summary: `Added member to ${department.name}.`,
    organizationId,
    metadata: { personId, isLeader },
  });
  return { departmentId, personId };
}

export async function removeDepartmentMember(
  deps: DepartmentDeps,
  actor: ActorContext,
  departmentId: string,
  personId: string,
) {
  assertCanManageDepartment(actor, departmentId);
  const organizationId = requireOrganizationId(actor);
  await deps.departments.removeMember(organizationId, departmentId, personId);
  await deps.audit.record({
    action: "departments.member_removed",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "department",
    targetId: departmentId,
    summary: `Removed member from department.`,
    organizationId,
    metadata: { personId },
  });
  return { departmentId, personId };
}
