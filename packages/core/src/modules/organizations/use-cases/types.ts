import type { AuditPort } from "../../../shared/audit";
import type { ClockPort } from "../../../shared/clock";
import type { PermissionRepositoryPort } from "../../permissions/ports";
import type { OrganizationRepositoryPort } from "../ports";

export interface OrganizationDeps {
  readonly organizations: OrganizationRepositoryPort;
  readonly permissions: PermissionRepositoryPort;
  readonly clock: ClockPort;
  readonly audit: AuditPort;
}
