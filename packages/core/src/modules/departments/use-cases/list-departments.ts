import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import type { DepartmentDeps } from "./types";

export interface DepartmentView {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  /** Toggle is the presence of department_module(rehearsals), not a boolean column. */
  readonly hasRehearsals: boolean;
  readonly isLeader: boolean;
  readonly isMember: boolean;
}

export async function listDepartments(
  deps: DepartmentDeps,
  actor: ActorContext,
): Promise<readonly DepartmentView[]> {
  const organizationId = requireOrganizationId(actor);
  const departments = await deps.departments.list(organizationId);
  return Promise.all(
    departments.map(async (department) => {
      const modules = await deps.departments.listModules(organizationId, department.id);
      const members = await deps.departments.listMembers(organizationId, department.id);
      const own = members.find((member) => member.personId === actor.personId);
      return {
        id: department.id,
        name: department.name,
        description: department.description,
        hasRehearsals: modules.some((module) => module.moduleKey === "rehearsals" && module.enabled),
        isLeader: Boolean(own?.isLeader) || actor.ledDepartmentIds.includes(department.id),
        isMember: Boolean(own),
      };
    }),
  );
}
