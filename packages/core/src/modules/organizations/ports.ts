import type { UserPreferencesInput } from "./schemas";

export interface OrganizationRecord {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly createdAt: Date;
}

export interface UserPreferences extends UserPreferencesInput {}

export interface OrganizationRepositoryPort {
  getOrganization(organizationId: string): Promise<OrganizationRecord | null>;
  updateOrganization(
    organizationId: string,
    patch: Partial<Pick<OrganizationRecord, "name" | "slug">>,
  ): Promise<OrganizationRecord>;
  getUserPreferences(userId: string): Promise<UserPreferences>;
  setUserPreferences(userId: string, preferences: UserPreferences): Promise<void>;
}
