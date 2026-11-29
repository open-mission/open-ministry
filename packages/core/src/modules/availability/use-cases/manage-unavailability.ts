import { forbiddenError, notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { unavailabilitySchema, type UnavailabilityInput } from "../schemas";
import { assertCanEditTarget, assertCanReadTarget, revealReason } from "../policy";
import type { AvailabilityDeps } from "./types";

export async function listUnavailability(
  deps: AvailabilityDeps,
  actor: ActorContext,
  personId?: string,
) {
  const organizationId = requireOrganizationId(actor);
  const target = personId ?? actor.personId;
  if (!target) throw forbiddenError("No linked person for this user.");
  const departmentIds = await deps.availability.listDepartmentIds(organizationId, target);
  assertCanReadTarget(actor, target, departmentIds);
  const rows = await deps.availability.listUnavailability(organizationId, target);
  return rows.map((row) => ({ ...row, reason: revealReason(actor, target, row.reason) }));
}

export async function saveUnavailability(
  deps: AvailabilityDeps,
  actor: ActorContext,
  input: UnavailabilityInput,
  personId?: string,
) {
  const organizationId = requireOrganizationId(actor);
  const target = personId ?? actor.personId;
  if (!target) throw forbiddenError("No linked person for this user.");
  const departmentIds = await deps.availability.listDepartmentIds(organizationId, target);
  assertCanEditTarget(actor, target, departmentIds);
  const parsed = unavailabilitySchema.parse(input);
  const saved = await deps.availability.saveUnavailability(organizationId, target, parsed);
  await deps.audit.record({
    action: "availability.block_saved",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "person",
    targetId: target,
    summary: `Saved unavailability for ${parsed.date}.`,
    organizationId,
  });
  return { ...saved, reason: revealReason(actor, target, saved.reason) };
}

export async function deleteUnavailability(
  deps: AvailabilityDeps,
  actor: ActorContext,
  id: string,
  personId?: string,
) {
  const organizationId = requireOrganizationId(actor);
  const target = personId ?? actor.personId;
  if (!target) throw forbiddenError("No linked person for this user.");
  const departmentIds = await deps.availability.listDepartmentIds(organizationId, target);
  assertCanEditTarget(actor, target, departmentIds);
  const existing = (await deps.availability.listUnavailability(organizationId, target)).find(
    (item) => item.id === id,
  );
  if (!existing) throw notFoundError("Unavailability");
  await deps.availability.deleteUnavailability(organizationId, target, id);
  return { id };
}
