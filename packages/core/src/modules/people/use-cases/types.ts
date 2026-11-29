import type { AuditPort } from "../../../shared/audit";
import type { ClockPort } from "../../../shared/clock";
import type { PeopleRepositoryPort } from "../ports";

export interface PeopleDeps {
  readonly people: PeopleRepositoryPort;
  readonly clock: ClockPort;
  readonly audit: AuditPort;
}
