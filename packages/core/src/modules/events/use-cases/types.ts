import type { AuditPort } from "../../../shared/audit";
import type { ClockPort } from "../../../shared/clock";
import type { PermissionRepositoryPort } from "../../permissions/ports";
import type { EventRepositoryPort } from "../ports";

export interface EventDeps {
  readonly events: EventRepositoryPort;
  readonly permissions: PermissionRepositoryPort;
  readonly clock: ClockPort;
  readonly audit: AuditPort;
}
