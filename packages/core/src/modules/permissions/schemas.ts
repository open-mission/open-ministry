import { z } from "zod";
import { ORGANIZATION_ROLES } from "../../shared/actor";
import { ACTION_SCOPES, MODULE_KEYS, PERMISSION_ROLES } from "./catalog";

export const organizationRoleSchema = z.enum(ORGANIZATION_ROLES);
export const moduleKeySchema = z.enum(MODULE_KEYS);
export const permissionRoleSchema = z.enum(PERMISSION_ROLES);
export const actionScopeSchema = z.enum(ACTION_SCOPES);

export const permissionSnapshotSchema = z.object({
  moduleKey: moduleKeySchema,
  action: z.string().min(1),
  isOrganizationModuleEnabled: z.boolean(),
  userRole: z.enum(["admin", "member"]),
  userId: z.string().min(1),
  userPersonId: z.string().nullable().optional(),
  scope: z
    .object({
      departmentId: z.string().optional(),
      eventId: z.string().optional(),
      targetPersonId: z.string().optional(),
    })
    .optional(),
  departmentContext: z
    .object({
      departmentId: z.string(),
      departmentBelongsToOrganization: z.boolean(),
      isModuleActiveInDepartment: z.boolean(),
      isUserMember: z.boolean(),
      isUserLeader: z.boolean(),
      hasActiveGrant: z.boolean(),
    })
    .nullable()
    .optional(),
  eventContext: z
    .object({
      eventBelongsToOrganization: z.boolean(),
      departmentIds: z.array(z.string()),
      departments: z.array(
        z.object({
          departmentId: z.string(),
          isModuleActiveInDepartment: z.boolean(),
          isUserMember: z.boolean(),
          isUserLeader: z.boolean(),
          hasActiveGrant: z.boolean(),
        }),
      ),
    })
    .nullable()
    .optional(),
  userHasActiveLedMusicDepartment: z.boolean().optional(),
  userHasAnyActiveDepartmentForModule: z.boolean().optional(),
  policy: z.record(z.string(), z.record(z.string(), z.record(z.string(), z.boolean()))).optional(),
});

export const setRolePermissionSchema = z.object({
  organizationId: z.string().min(1),
  role: permissionRoleSchema,
  moduleKey: moduleKeySchema,
  action: z.string().min(1),
  enabled: z.boolean(),
});

export const grantDepartmentPermissionSchema = z.object({
  organizationId: z.string().min(1),
  departmentId: z.string().min(1),
  moduleKey: moduleKeySchema,
  action: z.string().min(1),
  grantedToUserId: z.string().min(1),
});

export type PermissionSnapshotInput = z.input<typeof permissionSnapshotSchema>;
export type SetRolePermissionInput = z.infer<typeof setRolePermissionSchema>;
export type GrantDepartmentPermissionInput = z.infer<typeof grantDepartmentPermissionSchema>;
