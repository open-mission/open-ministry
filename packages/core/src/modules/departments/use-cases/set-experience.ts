import { forbiddenError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanEditExperience, canViewExperience } from "../policy";
import type { ExperienceInput } from "../schemas";
import type { DepartmentDeps } from "./types";

export async function setExperience(
  deps: DepartmentDeps,
  actor: ActorContext,
  departmentId: string,
  personId: string,
  input: ExperienceInput,
) {
  assertCanEditExperience(actor, departmentId);
  if (!canViewExperience(actor, departmentId, personId)) {
    throw forbiddenError("You cannot change your own leadership-only experience level.");
  }
  const organizationId = requireOrganizationId(actor);
  const member = await deps.departments.findMember(organizationId, departmentId, personId);
  if (!member) throw forbiddenError("Target must be a member of this department.");
  await deps.departments.setExperience(organizationId, departmentId, personId, input.functionId, input.level);
  await deps.audit.record({
    action: "departments.experience_updated",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "department",
    targetId: departmentId,
    summary: "Experience level updated.",
    organizationId,
    metadata: { personId, functionId: input.functionId, level: input.level },
  });
  return { departmentId, personId, ...input };
}
