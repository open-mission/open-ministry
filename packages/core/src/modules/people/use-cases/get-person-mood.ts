import { notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanViewPastoral } from "../policy";
import type { PeopleDeps } from "./types";

export async function getPersonMood(
  deps: PeopleDeps,
  actor: ActorContext,
  personId: string,
  limit = 30,
) {
  const organizationId = requireOrganizationId(actor);
  const person = await deps.people.findById(organizationId, personId);
  if (!person) throw notFoundError("Person");
  const departmentIds = await deps.people.listDepartmentIds(organizationId, personId);
  assertCanViewPastoral(actor, person, departmentIds);
  return deps.people.listMoods(organizationId, personId, Math.min(limit, 60));
}
