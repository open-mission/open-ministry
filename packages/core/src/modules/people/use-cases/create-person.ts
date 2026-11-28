import { conflictError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanManagePeople } from "../policy";
import type { PersonInput } from "../schemas";
import type { PeopleDeps } from "./types";

export async function createPerson(deps: PeopleDeps, actor: ActorContext, input: PersonInput) {
  assertCanManagePeople(actor);
  const organizationId = requireOrganizationId(actor);
  if (input.email) {
    const existing = await deps.people.findByEmail(organizationId, input.email);
    if (existing) throw conflictError("A person with this email already exists.");
  }
  const person = await deps.people.create(organizationId, input);
  await deps.audit.record({
    action: "people.created",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "person",
    targetId: person.id,
    summary: `Created person ${person.name}.`,
    organizationId,
  });
  return person;
}
