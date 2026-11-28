import {
  isOrganizationAdmin,
  requireNotImpersonating,
  type ActorContext,
} from "../../shared/actor";
import { forbiddenError } from "../../shared/errors";

export function isSelf(actor: ActorContext, personId: string): boolean {
  return Boolean(actor.personId && actor.personId === personId);
}

export function canManageTarget(
  actor: ActorContext,
  targetPersonId: string,
  targetDepartmentIds: readonly string[] = [],
): boolean {
  if (isSelf(actor, targetPersonId)) return true;
  if (isOrganizationAdmin(actor)) return true;
  return actor.ledDepartmentIds.some((id) => targetDepartmentIds.includes(id));
}

export function canReadTarget(
  actor: ActorContext,
  targetPersonId: string,
  targetDepartmentIds: readonly string[] = [],
): boolean {
  if (canManageTarget(actor, targetPersonId, targetDepartmentIds)) return true;
  return actor.departmentIds.some((id) => targetDepartmentIds.includes(id));
}

export function assertCanEditTarget(
  actor: ActorContext,
  targetPersonId: string,
  targetDepartmentIds: readonly string[] = [],
): void {
  requireNotImpersonating(actor);
  if (!canManageTarget(actor, targetPersonId, targetDepartmentIds)) {
    throw forbiddenError("You cannot edit availability for this person.");
  }
}

export function assertCanReadTarget(
  actor: ActorContext,
  targetPersonId: string,
  targetDepartmentIds: readonly string[] = [],
): void {
  if (!canReadTarget(actor, targetPersonId, targetDepartmentIds)) {
    throw forbiddenError("You cannot view availability for this person.");
  }
}

/** Leaders see who is unavailable; only the owner and admins see the reason. */
export function revealReason(actor: ActorContext, ownerPersonId: string, reason: string | null): string | null {
  if (!reason) return null;
  return isSelf(actor, ownerPersonId) || isOrganizationAdmin(actor) ? reason : null;
}
