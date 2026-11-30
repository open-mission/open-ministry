import type { ActorContext } from "../../../shared/actor";
import { conflictError, notFoundError } from "../../../shared/errors";
import { assertCanAccessJob, assertJobOrganization } from "../policy";
import { jobIdSchema } from "../schemas";
import type { JobDeps } from "./types";

/** Reenfileira um job falho; jobs concluídos ou em andamento são recusados. */
export async function retryJob(deps: JobDeps, actor: ActorContext, jobId: string) {
  const organizationId = assertJobOrganization(actor);
  const id = jobIdSchema.parse(jobId);
  const job = await deps.jobs.get(organizationId, id);
  if (!job) throw notFoundError("Job");
  assertCanAccessJob(actor, job);
  if (job.status !== "failed") {
    throw conflictError("Only failed jobs can be retried.");
  }
  return deps.jobs.retry(organizationId, id);
}
