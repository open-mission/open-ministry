import { isImpersonating, type ActorContext } from "../../shared/actor";
import { forbiddenError, impersonationActiveError } from "../../shared/errors";
import {
  canImpersonate,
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
  const churchAdmin =
    actor.role === "owner" || actor.role === "admin" ? isMemberOfActiveOrganization : false;
  const platformAdmin = actor.platformRole === "super_admin" && canImpersonate(actor.platformRole);
  if (!churchAdmin && !platformAdmin) {
    throw forbiddenError("You are not allowed to impersonate this user.");
  }
}
