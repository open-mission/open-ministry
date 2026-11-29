import { forbiddenError } from "../../../shared/errors";
import { requireNotImpersonating, requireOrganizationId, type ActorContext } from "../../../shared/actor";
import type { DepartmentDeps } from "./types";

/** Only church administrators may name or remove department leaders. */
export async function setDepartmentLeader(
  deps: DepartmentDeps,
  actor: ActorContext,
  departmentId: string,
  personId: string,
  isLeader: boolean,
) {
  requireNotImpersonating(actor);
  const organizationId = requireOrganizationId(actor);
  if (actor.role !== "owner" && actor.role !== "admin") {
    throw forbiddenError("Only church administrators can assign department leaders.");
  }
  const member = await deps.departments.findMember(organizationId, departmentId, personId);
  if (!member) throw forbiddenError("Target must be a member of this department.");
  await deps.departments.setLeader(organizationId, departmentId, personId, isLeader);
  await deps.audit.record({
    action: "departments.leader_changed",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "department",
    targetId: departmentId,
    summary: isLeader ? "Leader assigned." : "Leader removed.",
    organizationId,
    metadata: { personId, isLeader },
  });
  return { departmentId, personId, isLeader };
}
