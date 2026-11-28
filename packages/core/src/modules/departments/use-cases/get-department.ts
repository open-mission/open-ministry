import { notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { canViewExperience, departmentAccess, canManageDepartmentAccess } from "../policy";
import type { DepartmentDeps } from "./types";

export async function getDepartment(
  deps: DepartmentDeps,
  actor: ActorContext,
  departmentId: string,
) {
  const organizationId = requireOrganizationId(actor);
  const department = await deps.departments.findById(organizationId, departmentId);
  if (!department) throw notFoundError("Department");
  const members = await deps.departments.listMembers(organizationId, departmentId);
  const modules = await deps.departments.listModules(organizationId, departmentId);
  const canSeeExperience = canManageDepartmentAccess(departmentAccess(actor, departmentId));
  const experiences = canSeeExperience
    ? await deps.departments.listExperiences(organizationId, departmentId)
    : [];
  return {
    department: { ...department },
    members: members.map((member) => ({
      ...member,
      // Experience is never included for a plain volunteer.
      experienceLevels: canViewExperience(actor, departmentId, member.personId)
        ? experiences.filter((item) => item.personId === member.personId)
        : [],
    })),
    modules,
    hasRehearsals: modules.some((module) => module.moduleKey === "rehearsals" && module.enabled),
    canSeeExperience,
  };
}
