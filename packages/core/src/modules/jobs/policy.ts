import {
  isOrganizationAdmin,
  requireNotImpersonating,
  requireOrganizationId,
  type ActorContext,
} from "../../shared/actor";
import { forbiddenError } from "../../shared/errors";
import type { JobRecord } from "./ports";

export function assertJobOrganization(actor: ActorContext): string {
  requireNotImpersonating(actor);
  return requireOrganizationId(actor);
}

export const isJobOwner = (actor: ActorContext, job: JobRecord): boolean =>
  Boolean(job.createdById && job.createdById === actor.userId);

export function assertCanAccessJob(actor: ActorContext, job: JobRecord): void {
  const organizationId = assertJobOrganization(actor);
  if (job.organizationId !== organizationId) {
    throw forbiddenError("Organization mismatch.");
  }
  if (isOrganizationAdmin(actor)) return;
  if (!isJobOwner(actor, job)) {
    throw forbiddenError("Only administrators or the job owner can access this job.");
  }
}

/** Members are restricted to their own jobs; admins see every job in the church. */
export function jobVisibility(actor: ActorContext): { createdById?: string } {
  assertJobOrganization(actor);
  return isOrganizationAdmin(actor) ? {} : { createdById: actor.userId };
}
