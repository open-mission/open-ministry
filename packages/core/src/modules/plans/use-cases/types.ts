import type { AuditPort } from "../../../shared/audit";
import type { ClockPort } from "../../../shared/clock";
import type { EventRepositoryPort } from "../../events/ports";
import type { PermissionRepositoryPort } from "../../permissions/ports";
import type { JobPort, PlanRepositoryPort } from "../ports";

export interface PlanDeps {
  readonly plans: PlanRepositoryPort;
  readonly events: EventRepositoryPort;
  readonly permissions: PermissionRepositoryPort;
  readonly pdfJobs: JobPort;
  readonly clock: ClockPort;
  readonly audit: AuditPort;
}
