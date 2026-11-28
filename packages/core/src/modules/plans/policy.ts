import {
  isOrganizationAdmin,
  requireNotImpersonating,
  requireOrganizationId,
  type ActorContext,
} from "../../shared/actor";
import { forbiddenError } from "../../shared/errors";
import { assertModuleEnabled } from "../permissions/policy";
import type { PermissionRepositoryPort } from "../permissions/ports";
import type { EventRecord } from "../events/ports";

export async function assertCanManagePlan(
  permissions: PermissionRepositoryPort,
  actor: ActorContext,
  event: EventRecord,
): Promise<string> {
  const organizationId = requireOrganizationId(actor);
  requireNotImpersonating(actor);
  await assertModuleEnabled(permissions, actor, "schedules");
  if (isOrganizationAdmin(actor)) return organizationId;
  if (event.departmentIds.some((id) => actor.ledDepartmentIds.includes(id))) return organizationId;
  throw forbiddenError("You cannot manage this event plan.");
}
