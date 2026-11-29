import type { AuditPort } from "../../../shared/audit";
import type { ClockPort } from "../../../shared/clock";
import type { AvailabilityRepositoryPort } from "../ports";

export interface AvailabilityDeps {
  readonly availability: AvailabilityRepositoryPort;
  readonly clock: ClockPort;
  readonly audit: AuditPort;
}
