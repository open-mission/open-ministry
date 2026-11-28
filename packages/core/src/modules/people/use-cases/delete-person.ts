import { conflictError, notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanManagePeople } from "../policy";
import type { PeopleDeps } from "./types";

export async function deletePerson(
  deps: PeopleDeps,
  actor: ActorContext,
  personId: string,
  force: boolean,
) {
  assertCanManagePeople(actor);
  const organizationId = requireOrganizationId(actor);
  const person = await deps.people.findById(organizationId, personId);
  if (!person) throw notFoundError("Person");
  if (person.userId && !force) {
    throw conflictError("Person is linked to an account; use force to unlink before deleting.");
  }
  if (person.userId) await deps.people.setLink(organizationId, personId, null);
  await deps.people.remove(organizationId, personId);
  await deps.audit.record({
    action: "people.deleted",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "person",
    targetId: personId,
    summary: `Deleted person ${person.name}.`,
    organizationId,
    metadata: { forceUnlinked: Boolean(person.userId) },
  });
  return { id: personId };
}
