import type { AuditPort } from "../../../shared/audit";
import type { ClockPort } from "../../../shared/clock";
import type { DepartmentRepositoryPort } from "../../departments/ports";
import type { PermissionRepositoryPort } from "../../permissions/ports";
import type { LyricsSearchPort, SongRepositoryPort, SongUsagePort } from "../ports";

export interface SongDeps {
  readonly songs: SongRepositoryPort;
  readonly songUsage: SongUsagePort;
  readonly departments: DepartmentRepositoryPort;
  readonly permissions: PermissionRepositoryPort;
  readonly lyrics: LyricsSearchPort;
  readonly clock: ClockPort;
  readonly audit: AuditPort;
}
