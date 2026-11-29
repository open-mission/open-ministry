import { conflictError, forbiddenError, notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanManagePeople } from "../policy";
import type { PeopleDeps } from "./types";

/** Admin-only link/unlink. Real rule: a user cannot back two persons in the same church. */
export async function setPersonLink(
  deps: PeopleDeps,
  actor: ActorContext,
  personId: string,
  userId: string | null,
  force: boolean,
) {
  assertCanManagePeople(actor);
  const organizationId = requireOrganizationId(actor);
  const person = await deps.people.findById(organizationId, personId);
  if (!person) throw notFoundError("Person");
  if (person.userId && !force) {
    throw conflictError("Person is already linked; use force to replace the link.");
  }
  if (userId) {
    if (!(await deps.people.hasOrganizationMembership(organizationId, userId))) {
      throw forbiddenError("User is not a member of this church.");
    }
    const other = await deps.people.findByUserId(organizationId, userId);
    if (other && other.id !== personId) {
      throw conflictError("This user is already linked to another person in this church.");
    }
  }
  await deps.people.setLink(organizationId, personId, userId);
  await deps.audit.record({
    action: "people.link_changed",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "person",
    targetId: personId,
    summary: userId ? "Person linked to an account." : "Person unlinked from account.",
    organizationId,
  });
  return { id: personId, userId };
}
