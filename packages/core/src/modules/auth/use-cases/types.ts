import type { AuditPort } from "../../../shared/audit";
import type { ClockPort } from "../../../shared/clock";
import type { AuthRepositoryPort } from "../ports";

export interface AuthDeps {
  readonly auth: AuthRepositoryPort;
  readonly clock: ClockPort;
  readonly audit: AuditPort;
}
