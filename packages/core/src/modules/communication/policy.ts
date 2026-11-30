import {
  isOrganizationAdmin,
  requireNotImpersonating,
  type ActorContext,
} from "../../shared/actor";
import { forbiddenError } from "../../shared/errors";
import { assertModuleEnabled } from "../permissions/policy";
import type { PermissionRepositoryPort } from "../permissions/ports";
import type { AnnouncementTarget } from "./schemas";

export interface CommunicationAccessDeps {
  readonly permissions: PermissionRepositoryPort;
}

export async function assertAnnouncementsModule(
  deps: CommunicationAccessDeps,
  actor: ActorContext,
): Promise<string> {
  return assertModuleEnabled(deps.permissions, actor, "announcements");
}

/**
 * Owner/admin may target anything. Leaders can send to their own department
 * (and to people who belong to it). Members are read-only on their own inbox.
 */
export function assertCanSend(
  actor: ActorContext,
  target: AnnouncementTarget,
  departmentId?: string | null,
): void {
  requireNotImpersonating(actor);
  if (isOrganizationAdmin(actor)) return;
  if (
    actor.ledDepartmentIds.length > 0 &&
    target !== "all" &&
    departmentId &&
    actor.ledDepartmentIds.includes(departmentId)
  ) {
    return;
  }
  throw forbiddenError("Only administrators or leaders of the target department can send announcements.");
}

/** Delivery logs can contain provider errors and recipient details: admins only. */
export function assertCanReadLogs(actor: ActorContext): void {
  if (isOrganizationAdmin(actor)) return;
  throw forbiddenError("Only church administrators can read delivery logs.");
}

/** WhatsApp message logs allow church admins (org-wide) or department leaders (scoped to led departments). */
export function assertCanReadWhatsappLogs(actor: ActorContext): readonly string[] | undefined {
  if (isOrganizationAdmin(actor)) return undefined;
  if (actor.ledDepartmentIds.length > 0) return actor.ledDepartmentIds;
  throw forbiddenError("Only administrators or department leaders can read WhatsApp message logs.");
}

export function assertCanRetryDelivery(actor: ActorContext): void {
  requireNotImpersonating(actor);
  if (isOrganizationAdmin(actor)) return;
  throw forbiddenError("Only church administrators can retry a delivery.");
}

export function assertCanReadTemplates(actor: ActorContext): void {
  if (isOrganizationAdmin(actor) || actor.ledDepartmentIds.length > 0) return;
  throw forbiddenError("Only administrators or department leaders can read message templates.");
}

export function assertCanManageTemplates(actor: ActorContext): void {
  requireNotImpersonating(actor);
  if (isOrganizationAdmin(actor)) return;
  throw forbiddenError("Only church administrators can manage message templates.");
}
