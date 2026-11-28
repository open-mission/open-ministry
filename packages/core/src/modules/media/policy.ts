import {
  isOrganizationAdmin,
  requireNotImpersonating,
  requireOrganizationId,
  type ActorContext,
} from "../../shared/actor";
import { forbiddenError } from "../../shared/errors";
import type { MediaRecord } from "./ports";

export function assertMediaOrganization(actor: ActorContext): string {
  requireNotImpersonating(actor);
  return requireOrganizationId(actor);
}

export const isMediaOwner = (actor: ActorContext, media: MediaRecord): boolean =>
  Boolean(media.uploadedById && media.uploadedById === actor.userId);

export function assertCanAccessMedia(actor: ActorContext, media: MediaRecord): void {
  const organizationId = assertMediaOrganization(actor);
  if (media.organizationId !== organizationId) {
    throw forbiddenError("Organization mismatch.");
  }
  if (isOrganizationAdmin(actor)) return;
  if (!isMediaOwner(actor, media)) {
    throw forbiddenError("Only administrators or the uploader can access this file.");
  }
}

/** Members are restricted to their own uploads; admins see every file in the church. */
export function mediaVisibility(actor: ActorContext): { uploadedById?: string } {
  assertMediaOrganization(actor);
  return isOrganizationAdmin(actor) ? {} : { uploadedById: actor.userId };
}
