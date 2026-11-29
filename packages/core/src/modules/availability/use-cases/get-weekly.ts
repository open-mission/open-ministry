import { forbiddenError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertCanReadTarget } from "../policy";
import type { AvailabilityDeps } from "./types";

export async function getWeekly(
  deps: AvailabilityDeps,
  actor: ActorContext,
  personId?: string,
) {
  const organizationId = requireOrganizationId(actor);
  const target = personId ?? actor.personId;
  if (!target) throw forbiddenError("No linked person for this user.");
  const departmentIds = await deps.availability.listDepartmentIds(organizationId, target);
  assertCanReadTarget(actor, target, departmentIds);
  return { personId: target, days: await deps.availability.getWeekly(organizationId, target) };
}
