import { forbiddenError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { saveWeeklySchema, type SaveWeeklyInput } from "../schemas";
import { assertCanEditTarget } from "../policy";
import type { AvailabilityDeps } from "./types";

export async function saveWeekly(
  deps: AvailabilityDeps,
  actor: ActorContext,
  input: SaveWeeklyInput,
  personId?: string,
) {
  const organizationId = requireOrganizationId(actor);
  const target = personId ?? actor.personId;
  if (!target) throw forbiddenError("No linked person for this user.");
  const departmentIds = await deps.availability.listDepartmentIds(organizationId, target);
  assertCanEditTarget(actor, target, departmentIds);
  const parsed = saveWeeklySchema.parse(input);
  await deps.availability.saveWeekly(organizationId, target, parsed);
  await deps.audit.record({
    action: "availability.weekly_saved",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "person",
    targetId: target,
    summary: `Saved ${parsed.days.length} weekly availability days.`,
    organizationId,
  });
  return { personId: target, saved: parsed.days.length };
}
