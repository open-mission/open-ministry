import {
  isOrganizationAdmin,
  requireNotImpersonating,
  type ActorContext,
} from "../../shared/actor";
import { forbiddenError } from "../../shared/errors";
import type { PersonRecord } from "./ports";

/** Admin or leader of at least one department the target belongs to. */
export function canViewPerson(
  actor: ActorContext,
  person: PersonRecord,
  targetDepartmentIds: readonly string[] = [],
): boolean {
  if (isOrganizationAdmin(actor)) return true;
  if (actor.personId && actor.personId === person.id) return true;
  if (actor.userId && person.userId === actor.userId) return true;
  return actor.ledDepartmentIds.some((id) => targetDepartmentIds.includes(id));
}

export function assertCanManagePeople(actor: ActorContext): void {
  requireNotImpersonating(actor);
  if (!isOrganizationAdmin(actor)) {
    throw forbiddenError("Only church administrators can manage people.");
  }
}

/** Felicitômetro and pastoral notes: leader of the person's department, admin, or the person itself. */
export function assertCanViewPastoral(
  actor: ActorContext,
  person: PersonRecord,
  targetDepartmentIds: readonly string[] = [],
): void {
  if (!canViewPerson(actor, person, targetDepartmentIds)) {
    throw forbiddenError("Pastoral records are restricted to leaders and the person itself.");
  }
}

/** Organization-wide overview is admin or any department leader — never a regular volunteer. */
export function assertCanViewMoodOverview(actor: ActorContext): void {
  requireNotImpersonating(actor);
  const isLeader = actor.ledDepartmentIds.length > 0;
  if (!isOrganizationAdmin(actor) && !isLeader) {
    throw forbiddenError("Mood overview is restricted to church leaders.");
  }
}

export function assertCanSaveMood(actor: ActorContext, person: PersonRecord): void {
  requireNotImpersonating(actor);
  if (!actor.personId || actor.personId !== person.id) {
    throw forbiddenError("You can only record your own daily mood.");
  }
}

export const isBirthdayInMonth = (birthday: string | null, month: number): boolean =>
  birthday !== null && Number(birthday.slice(5, 7)) === month;
