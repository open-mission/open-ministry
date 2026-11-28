import { notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanManagePeople } from "../policy";
import type { UpdatePersonInput } from "../schemas";
import type { PeopleDeps } from "./types";

export async function updatePerson(
  deps: PeopleDeps,
  actor: ActorContext,
  personId: string,
  input: UpdatePersonInput,
) {
  assertCanManagePeople(actor);
  const organizationId = requireOrganizationId(actor);
  const current = await deps.people.findById(organizationId, personId);
  if (!current) throw notFoundError("Person");
  const patch = current.userId
    ? { phone: input.phone, birthday: input.birthday }
    : input;
  const updated = await deps.people.update(organizationId, personId, patch);
  await deps.audit.record({
    action: "people.updated",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "person",
    targetId: personId,
    summary: `Updated person ${updated.name}.`,
    organizationId,
  });
  return updated;
}
