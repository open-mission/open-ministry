import { isOrganizationAdmin, requireNotImpersonating, type ActorContext } from "../../shared/actor";
import { forbiddenError } from "../../shared/errors";
import type { AssignmentRecord } from "./ports";

export function canAssign(actor: ActorContext, departmentId: string): boolean {
  if (requireNotImpersonatingSafe(actor)) return false;
  return isOrganizationAdmin(actor) || actor.ledDepartmentIds.includes(departmentId);
}

export function assertCanAssign(actor: ActorContext, departmentId: string): void {
  requireNotImpersonating(actor);
  if (!canAssign(actor, departmentId)) {
    throw forbiddenError("Only administrators and department leaders can assign volunteers.");
  }
}

export function assertCanRespond(actor: ActorContext, assignment: AssignmentRecord): void {
  requireNotImpersonating(actor);
  const isOwner = Boolean(actor.personId && actor.personId === assignment.personId);
  const isLeader = isOrganizationAdmin(actor) || actor.ledDepartmentIds.includes(assignment.departmentId);
  if (!isOwner && !isLeader) {
    throw forbiddenError("Only the assigned volunteer or a leader can respond to this assignment.");
  }
}

const requireNotImpersonatingSafe = (actor: ActorContext): boolean => Boolean(actor.impersonatorId);
