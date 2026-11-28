import type { FullPermissionPolicy } from "./defaults";
import type { ModuleKey } from "./catalog";
import type { GrantDepartmentPermissionInput, SetRolePermissionInput } from "./schemas";

export interface DepartmentPermissionGrant {
  readonly organizationId: string;
  readonly departmentId: string;
  readonly moduleKey: ModuleKey;
  readonly action: string;
  readonly grantedToUserId: string;
  readonly grantedByUserId: string;
  readonly revokedAt: Date | null;
}

export interface PermissionRepositoryPort {
  getPolicy(organizationId: string): Promise<FullPermissionPolicy>;
  setRolePermission(input: SetRolePermissionInput): Promise<void>;
  isModuleEnabled(organizationId: string, moduleKey: ModuleKey): Promise<boolean>;
  setModuleEnabled(organizationId: string, moduleKey: ModuleKey, enabled: boolean): Promise<void>;
  listActiveGrants(filter: {
    organizationId: string;
    departmentId?: string;
    moduleKey?: ModuleKey;
    action?: string;
  }): Promise<readonly DepartmentPermissionGrant[]>;
  grantDepartmentPermission(input: GrantDepartmentPermissionInput & { grantedByUserId: string }): Promise<void>;
  revokeDepartmentPermission(input: {
    organizationId: string;
    departmentId: string;
    moduleKey: ModuleKey;
    action: string;
    grantedToUserId: string;
    revokedByUserId: string;
  }): Promise<void>;
}
