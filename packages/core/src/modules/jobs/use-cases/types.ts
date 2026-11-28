import type { JobRepositoryPort } from "../ports";

export interface JobDeps {
  readonly jobs: JobRepositoryPort;
}
