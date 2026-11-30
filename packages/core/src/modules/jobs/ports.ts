import type { Page } from "../../shared/pagination";
import type { JobStatus } from "./schemas";

export interface JobRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly type: string;
  readonly status: JobStatus;
  readonly progress: number;
  readonly fileUrl: string | null;
  /** User who queued the job — members may only see/remove their own jobs. */
  readonly createdById: string | null;
  readonly createdAt: Date;
  readonly error?: string | null;
}

export interface JobListFilter {
  readonly status?: JobStatus;
  readonly createdById?: string;
  readonly page: number;
  readonly limit: number;
}

export interface JobRepositoryPort {
  list(organizationId: string, filter: JobListFilter): Promise<Page<JobRecord>>;
  get(organizationId: string, jobId: string): Promise<JobRecord | null>;
  /** Discard the stored artifact without deleting the job row. */
  remove(organizationId: string, jobId: string): Promise<void>;
  /** Delete the job row itself. Both methods are always organization-scoped. */
  delete(organizationId: string, jobId: string): Promise<void>;
  /** Requeue a failed job (status back to pending, progress 0, error cleared). */
  retry(organizationId: string, jobId: string): Promise<JobRecord>;
}
