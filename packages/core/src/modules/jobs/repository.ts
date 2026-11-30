import type { ClockPort } from "../../shared/clock";
import { paginate, type Page } from "../../shared/pagination";
import type { JobListFilter, JobRecord, JobRepositoryPort } from "./ports";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export type JobSeed = Pick<JobRecord, "organizationId" | "type"> &
  Partial<JobRecord>;

export function createInMemoryJobRepository(
  clock: ClockPort,
  seed: { jobs?: readonly JobSeed[] } = {},
): JobRepositoryPort {
  const jobs: Mutable<JobRecord>[] = (seed.jobs ?? []).map((item, index) => ({
    id: item.id ?? `job-${index + 1}`,
    organizationId: item.organizationId,
    type: item.type,
    status: item.status ?? "pending",
    progress: item.progress ?? 0,
    fileUrl: item.fileUrl ?? null,
    createdById: item.createdById ?? null,
    createdAt: item.createdAt ?? clock.now(),
    error: item.error ?? null,
  }));

  const scoped = (organizationId: string, jobId: string): Mutable<JobRecord> | undefined =>
    jobs.find((item) => item.organizationId === organizationId && item.id === jobId);

  const copy = (job: Mutable<JobRecord>): JobRecord => ({ ...job });

  return {
    async list(organizationId: string, filter: JobListFilter): Promise<Page<JobRecord>> {
      let rows = jobs.filter((item) => item.organizationId === organizationId);
      if (filter.createdById) {
        rows = rows.filter((item) => item.createdById === filter.createdById);
      }
      if (filter.status) rows = rows.filter((item) => item.status === filter.status);
      rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return paginate(rows.map(copy), { page: filter.page, limit: filter.limit });
    },
    async get(organizationId, jobId) {
      const job = scoped(organizationId, jobId);
      return job ? copy(job) : null;
    },
    async remove(organizationId, jobId) {
      const job = scoped(organizationId, jobId);
      if (job) job.fileUrl = null;
    },
    async retry(organizationId, jobId) {
      const job = scoped(organizationId, jobId);
      if (!job) throw new Error("Job not found");
      job.status = "pending";
      job.progress = 0;
      job.error = null;
      job.fileUrl = null;
      return { ...job };
    },
    async delete(organizationId, jobId) {
      const index = jobs.findIndex(
        (item) => item.organizationId === organizationId && item.id === jobId,
      );
      if (index >= 0) jobs.splice(index, 1);
    },
  };
}
