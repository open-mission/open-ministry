import type { AuditPort } from "../../../shared/audit";
import type { ClockPort } from "../../../shared/clock";
import type { AvailabilityRepositoryPort } from "../../availability/ports";
import type { EventRepositoryPort } from "../../events/ports";
import type { PermissionRepositoryPort } from "../../permissions/ports";
import type { ScheduleRepositoryPort } from "../ports";

export interface ScheduleDeps {
  readonly schedules: ScheduleRepositoryPort;
  readonly availability: AvailabilityRepositoryPort;
  readonly events: EventRepositoryPort;
  readonly permissions: PermissionRepositoryPort;
  readonly clock: ClockPort;
  readonly audit: AuditPort;
}
