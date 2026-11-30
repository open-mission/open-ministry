import type { AuditPort } from "../../../shared/audit";
import type { ClockPort } from "../../../shared/clock";
import type { DepartmentRepositoryPort } from "../../departments/ports";
import type { EventRepositoryPort } from "../../events/ports";
import type { PermissionRepositoryPort } from "../../permissions/ports";
import type { AttendanceRepositoryPort, RehearsalAlertsPort } from "../ports";

export interface RehearsalDeps {
  readonly attendance: AttendanceRepositoryPort;
  readonly rehearsalAlerts: RehearsalAlertsPort;
  readonly events: EventRepositoryPort;
  readonly departments: DepartmentRepositoryPort;
  readonly permissions: PermissionRepositoryPort;
  readonly clock: ClockPort;
  readonly audit: AuditPort;
}
