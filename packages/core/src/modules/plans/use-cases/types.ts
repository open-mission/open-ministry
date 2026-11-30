import type { AuditPort } from "../../../shared/audit";
import type { ClockPort } from "../../../shared/clock";
import type { RateLimitPort } from "../../../shared/rate-limit";
import type { EventRepositoryPort } from "../../events/ports";
import type { PermissionRepositoryPort } from "../../permissions/ports";
import type { JobPort, PlanPdfPort, PlanRepositoryPort } from "../ports";

export interface PlanDeps {
  readonly plans: PlanRepositoryPort;
  readonly events: EventRepositoryPort;
  readonly permissions: PermissionRepositoryPort;
  readonly pdfJobs: JobPort;
  readonly planPdf: PlanPdfPort;
  readonly rateLimiter: RateLimitPort;
  readonly clock: ClockPort;
  readonly audit: AuditPort;
}
