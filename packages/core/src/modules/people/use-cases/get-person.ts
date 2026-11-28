import { notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { canViewPerson } from "../policy";
import type { PeopleDeps } from "./types";

export interface PersonDetail {
  readonly person: Record<string, unknown>;
  readonly departmentIds: readonly string[];
  readonly assignments: readonly { eventId: string; title: string; startsAt: Date; status: string }[];
  readonly canManage: boolean;
  readonly canViewPastoral: boolean;
}

export async function getPerson(
  deps: PeopleDeps,
  actor: ActorContext,
  personId: string,
): Promise<PersonDetail> {
  const organizationId = requireOrganizationId(actor);
  const person = await deps.people.findById(organizationId, personId);
  if (!person) throw notFoundError("Person");
  const departmentIds = await deps.people.listDepartmentIds(organizationId, personId);
  if (!canViewPerson(actor, person, departmentIds)) throw notFoundError("Person");
  const assignments = await deps.people.listAssignments(organizationId, personId);
  const canManage = actor.role === "owner" || actor.role === "admin";
  return {
    person: canManage
      ? { ...person }
      : {
          id: person.id,
          name: person.name,
          phone: person.phone,
          birthday: person.birthday,
          image: null,
          email: person.userId === actor.userId ? person.email : null,
        },
    departmentIds,
    assignments,
    canManage,
    canViewPastoral: canViewPerson(actor, person, departmentIds),
  };
}
