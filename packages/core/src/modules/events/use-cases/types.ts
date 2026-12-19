import type { AuditPort } from "../../../shared/audit";
import type { ClockPort } from "../../../shared/clock";
import type { PermissionRepositoryPort } from "../../permissions/ports";
import type { EventRepositoryPort } from "../ports";
import type { DepartmentRepositoryPort } from "../../departments/ports";

export interface EventDeps {
  readonly events: EventRepositoryPort;
  readonly departments: DepartmentRepositoryPort;
  readonly permissions: PermissionRepositoryPort;
  readonly clock: ClockPort;
  readonly audit: AuditPort;
}
