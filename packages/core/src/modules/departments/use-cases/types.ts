import type { AuditPort } from "../../../shared/audit";
import type { ClockPort } from "../../../shared/clock";
import type { PermissionRepositoryPort } from "../../permissions/ports";
import type { DepartmentRepositoryPort } from "../ports";

export interface DepartmentDeps {
  readonly departments: DepartmentRepositoryPort;
  readonly permissions: PermissionRepositoryPort;
  readonly clock: ClockPort;
  readonly audit: AuditPort;
}
