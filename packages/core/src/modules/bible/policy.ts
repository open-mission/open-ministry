import {
  requireNotImpersonating,
  requireOrganizationId,
  type ActorContext,
} from "../../shared/actor";

/** The verse feed needs an active church context and must not run on an impersonated session. */
export function assertCanReadBible(actor: ActorContext): string {
  requireNotImpersonating(actor);
  return requireOrganizationId(actor);
}
