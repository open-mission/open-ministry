import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  buildDefaultPermissionPolicy,
  type FullPermissionPolicy,
  type ModuleKey,
  type PermissionRepositoryPort,
} from "@openministry/core";

export function createDrizzlePermissionRepository(): PermissionRepositoryPort {
  return {
    async getPolicy(organizationId) {
      const policy = buildDefaultPermissionPolicy() as FullPermissionPolicy;
      const rows = await db.query.organizationRolePermission.findMany({
        where: eq(schema.organizationRolePermission.organizationId, organizationId),
      });
      for (const row of rows) {
        const role = row.role as keyof FullPermissionPolicy;
        if (!policy[role]) continue;
        const moduleKey = row.moduleKey as ModuleKey;
        if (!policy[role][moduleKey]) continue;
        policy[role][moduleKey][row.action] = row.enabled;
      }
      return policy;
    },
    async setRolePermission(input) {
      await db
        .insert(schema.organizationRolePermission)
        .values({
          id: crypto.randomUUID(),
          organizationId: input.organizationId,
          role: input.role,
          moduleKey: input.moduleKey,
          action: input.action,
          enabled: input.enabled,
        })
        .onConflictDoUpdate({
          target: [
            schema.organizationRolePermission.organizationId,
            schema.organizationRolePermission.role,
            schema.organizationRolePermission.moduleKey,
            schema.organizationRolePermission.action,
          ],
          set: { enabled: input.enabled },
        });
    },
    async isModuleEnabled(organizationId, moduleKey) {
      const row = await db.query.organizationModule.findFirst({
        where: and(
          eq(schema.organizationModule.organizationId, organizationId),
          eq(schema.organizationModule.moduleKey, moduleKey),
        ),
      });
      return row ? row.enabled : false;
    },
    async setModuleEnabled(organizationId, moduleKey, enabled) {
      await db
        .insert(schema.organizationModule)
        .values({ id: crypto.randomUUID(), organizationId, moduleKey, enabled })
        .onConflictDoUpdate({
          target: [schema.organizationModule.organizationId, schema.organizationModule.moduleKey],
          set: { enabled },
        });
    },
    async listActiveGrants(filter) {
      const rows = await db.query.departmentPermissionGrant.findMany({
        where: and(
          eq(schema.departmentPermissionGrant.organizationId, filter.organizationId),
          isNull(schema.departmentPermissionGrant.revokedAt),
          ...(filter.departmentId
            ? [eq(schema.departmentPermissionGrant.departmentId, filter.departmentId)]
            : []),
        ),
      });
      return rows.map((row) => ({
        organizationId: row.organizationId,
        departmentId: row.departmentId,
        moduleKey: row.moduleKey as ModuleKey,
        action: row.action,
        grantedToUserId: row.granteeUserId,
        grantedByUserId: row.grantedByUserId,
        revokedAt: row.revokedAt,
      }));
    },
    async grantDepartmentPermission(input) {
      await db
        .insert(schema.departmentPermissionGrant)
        .values({
          id: crypto.randomUUID(),
          organizationId: input.organizationId,
          departmentId: input.departmentId,
          moduleKey: input.moduleKey,
          action: input.action,
          granteeUserId: input.grantedToUserId,
          grantedByUserId: input.grantedByUserId,
        })
        .onConflictDoNothing();
    },
    async revokeDepartmentPermission(input) {
      await db
        .update(schema.departmentPermissionGrant)
        .set({ revokedAt: new Date(), revokedByUserId: input.revokedByUserId })
        .where(
          and(
            eq(schema.departmentPermissionGrant.organizationId, input.organizationId),
            eq(schema.departmentPermissionGrant.departmentId, input.departmentId),
            eq(schema.departmentPermissionGrant.moduleKey, input.moduleKey),
            eq(schema.departmentPermissionGrant.action, input.action),
            eq(schema.departmentPermissionGrant.granteeUserId, input.grantedToUserId),
            isNull(schema.departmentPermissionGrant.revokedAt),
          ),
        );
    },
  };
}
