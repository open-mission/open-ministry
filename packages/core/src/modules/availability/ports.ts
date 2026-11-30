import type {
  AvailabilityPeriod,
  UnavailabilityInput,
  SaveWeeklyInput,
} from "./schemas";

export interface WeeklyDayRecord {
  readonly dayOfWeek: number;
  readonly periods: readonly AvailabilityPeriod[];
  readonly notes: string | null;
  readonly informed: boolean;
  readonly updatedAt: Date | null;
}

export interface UnavailabilityRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly personId: string;
  readonly date: string;
  readonly reason: string | null;
  readonly allDay: boolean;
  readonly periods: readonly AvailabilityPeriod[];
  readonly createdAt: Date;
}

export interface AggregateEntry {
  readonly personId: string;
  readonly personName: string;
  readonly date: string;
  readonly isBlocked: boolean;
  readonly reason: string | null;
  /** `true` = dia inteiro bloqueado; períodos vazios nesse caso. */
  readonly allDay: boolean;
  readonly periods: readonly AvailabilityPeriod[];
}

export interface AvailabilityRepositoryPort {
  getWeekly(organizationId: string, personId: string): Promise<readonly WeeklyDayRecord[]>;
  saveWeekly(organizationId: string, personId: string, input: SaveWeeklyInput): Promise<void>;
  listUnavailability(organizationId: string, personId: string): Promise<readonly UnavailabilityRecord[]>;
  findUnavailability(organizationId: string, personId: string, date: string): Promise<UnavailabilityRecord | null>;
  saveUnavailability(organizationId: string, personId: string, input: UnavailabilityInput): Promise<UnavailabilityRecord>;
  deleteUnavailability(organizationId: string, personId: string, id: string): Promise<void>;
  findByDate(organizationId: string, from: string, to: string, personIds?: readonly string[]): Promise<readonly UnavailabilityRecord[]>;
  listPersonNames(organizationId: string, personIds: readonly string[]): Promise<Readonly<Record<string, string>>>;
  listDepartmentIds(organizationId: string, personId: string): Promise<readonly string[]>;
  listPersonIdsByDepartments(organizationId: string, departmentIds: readonly string[]): Promise<readonly string[]>;
}
