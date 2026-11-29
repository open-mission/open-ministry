import type { Page } from "../../shared/pagination";
import type { PersonInput, UpdatePersonInput, MoodInput } from "./schemas";

export interface PersonRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly userId: string | null;
  readonly name: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly birthday: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface MoodRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly personId: string;
  readonly userId: string | null;
  readonly date: string;
  readonly score: number;
  readonly needsPrayer: boolean;
  readonly needsTalk: boolean;
  readonly notes: string | null;
  readonly createdAt: Date;
}

export interface AssignmentSummary {
  readonly eventId: string;
  readonly title: string;
  readonly startsAt: Date;
  readonly status: string;
}

export interface PeopleRepositoryPort {
  list(organizationId: string, filter: {
    search?: string;
    departmentId?: string;
    hasAccount?: "all" | "linked" | "unlinked";
    birthdayMonth?: number;
    page: number;
    limit: number;
  }): Promise<Page<PersonRecord>>;
  findById(organizationId: string, personId: string): Promise<PersonRecord | null>;
  findByEmail(organizationId: string, email: string): Promise<PersonRecord | null>;
  findByUserId(organizationId: string, userId: string): Promise<PersonRecord | null>;
  create(organizationId: string, input: PersonInput): Promise<PersonRecord>;
  update(organizationId: string, personId: string, input: UpdatePersonInput): Promise<PersonRecord>;
  remove(organizationId: string, personId: string): Promise<void>;
  setLink(organizationId: string, personId: string, userId: string | null): Promise<void>;
  listDepartmentIds(organizationId: string, personId: string): Promise<readonly string[]>;
  listPersonIdsByDepartments(organizationId: string, departmentIds: readonly string[]): Promise<readonly string[]>;
  hasOrganizationMembership(organizationId: string, userId: string): Promise<boolean>;
  listAssignments(organizationId: string, personId: string): Promise<readonly AssignmentSummary[]>;
  listMoods(organizationId: string, personId: string, limit: number): Promise<readonly MoodRecord[]>;
  listOrganizationMoods(organizationId: string, since: string, personIds?: readonly string[]): Promise<readonly MoodRecord[]>;
  upsertMood(organizationId: string, personId: string, userId: string, date: string, input: MoodInput): Promise<MoodRecord>;
}
