import type { ActorContext } from "../../../shared/actor";
import { notFoundError } from "../../../shared/errors";
import { assertCanAccessJob, assertJobOrganization } from "../policy";
import { jobIdSchema } from "../schemas";
import { isSafeDownloadUrl } from "../security";
import type { JobDeps } from "./types";

export async function getJob(deps: JobDeps, actor: ActorContext, jobId: string) {
  const organizationId = assertJobOrganization(actor);
  const id = jobIdSchema.parse(jobId);
  const job = await deps.jobs.get(organizationId, id);
  if (!job) throw notFoundError("Job");
  assertCanAccessJob(actor, job);
  return {
    ...job,
    fileUrl: job.fileUrl && isSafeDownloadUrl(job.fileUrl) ? job.fileUrl : null,
  };
}
