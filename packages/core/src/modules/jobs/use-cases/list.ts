import { parsePagination } from "../../../shared/pagination";
import type { ActorContext } from "../../../shared/actor";
import { assertJobOrganization, jobVisibility } from "../policy";
import { listJobsSchema } from "../schemas";
import type { JobDeps } from "./types";

export async function listJobs(deps: JobDeps, actor: ActorContext, input: unknown = {}) {
  const organizationId = assertJobOrganization(actor);
  const parsed = listJobsSchema.parse(input ?? {});
  const page = parsePagination({ page: parsed.page, limit: parsed.limit });
  return deps.jobs.list(organizationId, {
    ...page,
    ...(parsed.status ? { status: parsed.status } : {}),
    ...jobVisibility(actor),
  });
}
