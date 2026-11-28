import type { AuditPort } from "../../../shared/audit";
import type { ClockPort } from "../../../shared/clock";
import type { ImpersonationPort, PlatformRepositoryPort } from "../ports";

export interface PlatformDeps {
  readonly platform: PlatformRepositoryPort;
  readonly impersonation: ImpersonationPort;
  readonly clock: ClockPort;
  readonly audit: AuditPort;
}
