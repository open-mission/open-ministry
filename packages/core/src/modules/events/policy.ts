import {
  isImpersonating,
  isOrganizationAdmin,
  requireNotImpersonating,
  requireOrganizationId,
  type ActorContext,
} from "../../shared/actor";
import { forbiddenError } from "../../shared/errors";
import { assertModuleEnabled } from "../permissions/policy";
import type { PermissionRepositoryPort } from "../permissions/ports";
import type { EventRecord } from "./ports";

export async function assertEventModule(
  permissions: PermissionRepositoryPort,
  actor: ActorContext,
): Promise<string> {
  const organizationId = requireOrganizationId(actor);
  if (isImpersonating(actor)) throw forbiddenError("Event management is unavailable during impersonation.");
  await assertModuleEnabled(permissions, actor, "agenda");
  return organizationId;
}

export function assertCanCreateEvent(actor: ActorContext, departmentIds: readonly string[]): void {
  requireNotImpersonating(actor);
  if (isOrganizationAdmin(actor)) return;
  if (
    departmentIds.length > 0 &&
    departmentIds.every((id) => actor.ledDepartmentIds.includes(id))
  ) {
    return;
  }
  throw forbiddenError("You cannot create events for this church.");
}

export function canManageEvent(actor: ActorContext, event: EventRecord): boolean {
  if (isImpersonating(actor)) return false;
  if (isOrganizationAdmin(actor)) return true;
  return event.departmentIds.some((id) => actor.ledDepartmentIds.includes(id));
}

export function assertCanManageEvent(actor: ActorContext, event: EventRecord): void {
  requireNotImpersonating(actor);
  if (!canManageEvent(actor, event)) {
    throw forbiddenError("You cannot manage this event.");
  }
}
