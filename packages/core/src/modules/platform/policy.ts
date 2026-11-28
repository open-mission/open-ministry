import { isImpersonating, isOrganizationAdmin, type ActorContext } from "../../shared/actor";
import { forbiddenError, impersonationActiveError } from "../../shared/errors";
import {
  canUsePlatformStatement,
  type PlatformRole,
  type PlatformStatement,
} from "../permissions/platform-policy";
import type { ImpersonationTarget } from "./ports";

export interface PlatformActor extends ActorContext {
  readonly platformRole: PlatformRole;
  readonly platformStatements: readonly PlatformStatement[];
}

/** Fail-closed: no platform action is allowed while impersonating a user. */
export function assertPlatformAccess(actor: PlatformActor, statement: PlatformStatement): void {
  if (isImpersonating(actor)) throw impersonationActiveError();
  if (!canUsePlatformStatement(actor.platformRole, statement)) {
    throw forbiddenError(`Platform permission required: ${statement}.`);
  }
  if (!actor.platformStatements.includes(statement)) {
    throw forbiddenError(`Platform scope required: ${statement}.`);
  }
}

export interface ImpersonationRules {
  readonly actor: PlatformActor;
  readonly target: ImpersonationTarget;
  readonly isMemberOfActiveOrganization: boolean;
}

export function assertCanImpersonate(rules: ImpersonationRules): void {
  const { actor, target, isMemberOfActiveOrganization } = rules;
  if (isImpersonating(actor)) throw impersonationActiveError();
  if (target.userId === actor.userId) throw forbiddenError("You cannot impersonate yourself.");
  if (target.isSuperAdmin || target.isBootstrap) {
    throw forbiddenError("Platform operators cannot be impersonated.");
  }
  if (actor.platformRole === "super_admin") {
    if (!actor.platformStatements.includes("manage-operators")) {
      throw forbiddenError("Explicit manage-operators grant is required to impersonate.");
    }
    return;
  }

  // A church admin may only impersonate a regular member of its own organization.
  if (
    isOrganizationAdmin(actor) &&
    isMemberOfActiveOrganization &&
    target.organizationRole === "member"
  ) {
    return;
  }
  throw forbiddenError("You are not allowed to impersonate this user.");
}
