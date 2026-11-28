import type { ModuleKey } from "./catalog";
import { buildDefaultPermissionPolicy } from "./defaults";
import type { DepartmentPermissionGrant, PermissionRepositoryPort } from "./ports";
import type { GrantDepartmentPermissionInput, SetRolePermissionInput } from "./schemas";
import type { FullPermissionPolicy } from "./defaults";
import type { ClockPort } from "../../shared/clock";

/** Default in-memory adapter; a Drizzle adapter can replace it without touching use cases. */
export function createInMemoryPermissionRepository(clock: ClockPort): PermissionRepositoryPort {
  const policies = new Map<string, FullPermissionPolicy>();
  const modules = new Map<string, Set<ModuleKey>>();
  const grants: DepartmentPermissionGrant[] = [];

  const policyFor = (organizationId: string): FullPermissionPolicy => {
    let policy = policies.get(organizationId);
    if (!policy) {
      policy = buildDefaultPermissionPolicy();
      policies.set(organizationId, policy);
    }
    return policy;
  };
  const moduleKeyFor = (organizationId: string): Set<ModuleKey> => {
    let enabled = modules.get(organizationId);
    if (!enabled) {
      enabled = new Set<ModuleKey>();
      modules.set(organizationId, enabled);
    }
    return enabled;
  };

  return {
    async getPolicy(organizationId) {
      const source = policyFor(organizationId);
      return {
        admin: { ...source.admin },
        leader: { ...source.leader },
        member: { ...source.member },
      } as FullPermissionPolicy;
    },
    async setRolePermission(input: SetRolePermissionInput) {
      const policy = policyFor(input.organizationId);
      policy[input.role][input.moduleKey][input.action] = input.enabled;
    },
    async isModuleEnabled(organizationId, moduleKey) {
      return moduleKeyFor(organizationId).has(moduleKey);
    },
    async setModuleEnabled(organizationId, moduleKey, enabled) {
      const set = moduleKeyFor(organizationId);
      if (enabled) set.add(moduleKey);
      else set.delete(moduleKey);
    },
    async listActiveGrants(filter) {
      return grants.filter(
        (grant) =>
          grant.organizationId === filter.organizationId &&
          grant.revokedAt === null &&
          (!filter.departmentId || grant.departmentId === filter.departmentId) &&
          (!filter.moduleKey || grant.moduleKey === filter.moduleKey) &&
          (!filter.action || grant.action === filter.action),
      );
    },
    async grantDepartmentPermission(
      input: GrantDepartmentPermissionInput & { grantedByUserId: string },
    ) {
      grants.push({
        organizationId: input.organizationId,
        departmentId: input.departmentId,
        moduleKey: input.moduleKey,
        action: input.action,
        grantedToUserId: input.grantedToUserId,
        grantedByUserId: input.grantedByUserId,
        revokedAt: null,
      });
    },
    async revokeDepartmentPermission(input) {
      const grant = grants.find(
        (candidate) =>
          candidate.organizationId === input.organizationId &&
          candidate.departmentId === input.departmentId &&
          candidate.moduleKey === input.moduleKey &&
          candidate.action === input.action &&
          candidate.grantedToUserId === input.grantedToUserId &&
          candidate.revokedAt === null,
      );
      if (grant) {
        grants.splice(grants.indexOf(grant), 1, {
          ...grant,
          revokedAt: clock.now(),
        });
      }
    },
  };
}
