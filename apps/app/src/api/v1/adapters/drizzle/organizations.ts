import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  defaultUserPreferences,
  type OrganizationRecord,
  type OrganizationRepositoryPort,
  type UserPreferences,
} from "@openministry/core";

export function createDrizzleOrganizationRepository(): OrganizationRepositoryPort {
  return {
    async getOrganization(organizationId) {
      const row = await db.query.organization.findFirst({
        where: eq(schema.organization.id, organizationId),
      });
      if (!row) return null;
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        createdAt: row.createdAt,
      } satisfies OrganizationRecord;
    },
    async updateOrganization(organizationId, patch) {
      await db
        .update(schema.organization)
        .set(patch)
        .where(eq(schema.organization.id, organizationId));
      const updated = await this.getOrganization(organizationId);
      if (!updated) throw new Error(`Organization ${organizationId} not found.`);
      return updated;
    },
    async getUserPreferences(userId) {
      const row = await db.query.userApiPreference.findFirst({
        where: eq(schema.userApiPreference.userId, userId),
      });
      if (!row) return defaultUserPreferences();
      return {
        theme: row.theme as UserPreferences["theme"],
        locale: row.locale as UserPreferences["locale"],
        emailNotifications: row.emailNotifications,
        whatsappNotifications: row.whatsappNotifications,
      };
    },
    async setUserPreferences(userId, preferences) {
      await db
        .insert(schema.userApiPreference)
        .values({ userId, ...preferences })
        .onConflictDoUpdate({
          target: schema.userApiPreference.userId,
          set: { ...preferences, updatedAt: new Date() },
        });
    },
  };
}
