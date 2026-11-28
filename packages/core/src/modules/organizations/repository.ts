import type { ClockPort } from "../../shared/clock";
import { defaultUserPreferences } from "./policy";
import type { OrganizationRecord, OrganizationRepositoryPort, UserPreferences } from "./ports";

export function createInMemoryOrganizationRepository(
  clock: ClockPort,
  seed?: readonly OrganizationRecord[],
): OrganizationRepositoryPort {
  const organizations = new Map<string, OrganizationRecord>(
    (seed ?? []).map((organization) => [organization.id, { ...organization }]),
  );
  const preferences = new Map<string, UserPreferences>();

  return {
    async getOrganization(organizationId) {
      const organization = organizations.get(organizationId);
      return organization ? { ...organization } : null;
    },
    async updateOrganization(organizationId, patch) {
      const organization = organizations.get(organizationId);
      if (!organization) throw new Error(`Organization ${organizationId} not found.`);
      const updated = { ...organization, ...patch };
      organizations.set(organizationId, updated);
      return { ...updated };
    },
    async getUserPreferences(userId) {
      return { ...(preferences.get(userId) ?? defaultUserPreferences()) };
    },
    async setUserPreferences(userId, next) {
      preferences.set(userId, { ...next });
    },
  };
}

export const newOrganization = (
  id: string,
  name: string,
  clock: ClockPort,
): OrganizationRecord => ({
  id,
  name,
  slug: id,
  createdAt: clock.now(),
});
