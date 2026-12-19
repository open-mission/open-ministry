import type { ClockPort } from "../../shared/clock";
import type {
  DepartmentMemberRecord,
  DepartmentModuleRecord,
  DepartmentRecord,
  DepartmentRepositoryPort,
  ExperienceRecord,
} from "./ports";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export function createInMemoryDepartmentRepository(
  clock: ClockPort,
  seed: { functions?: Readonly<Record<string, readonly { id: string; name: string }[]>> } = {},
): DepartmentRepositoryPort {
  const functions = seed.functions ?? {};
  const departments: Mutable<DepartmentRecord>[] = [];
  const members: Mutable<DepartmentMemberRecord>[] = [];
  const modules = new Map<string, Set<string>>();
  const experiences: Mutable<ExperienceRecord>[] = [];
  let sequence = 0;

  const find = (organizationId: string, departmentId: string): DepartmentRecord | undefined =>
    departments.find((item) => item.organizationId === organizationId && item.id === departmentId);

  return {
    async list(organizationId) {
      return departments.filter((item) => item.organizationId === organizationId).map((item) => ({ ...item }));
    },
    async findById(organizationId, departmentId) {
      const department = find(organizationId, departmentId);
      return department ? { ...department } : null;
    },
    async create(organizationId, input) {
      const record: DepartmentRecord = {
        id: `dept-${++sequence}`,
        organizationId,
        name: input.name,
        description: input.description ?? null,
        createdAt: clock.now(),
      };
      departments.push(record);
      return { ...record };
    },
    async update(organizationId, departmentId, input) {
      const department = find(organizationId, departmentId);
      if (!department) throw new Error(`Department ${departmentId} not found.`);
      Object.assign(department, {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
      });
      return { ...department };
    },
    async remove(organizationId, departmentId) {
      const index = departments.findIndex(
        (item) => item.organizationId === organizationId && item.id === departmentId,
      );
      if (index >= 0) departments.splice(index, 1);
    },
    async listMembers(organizationId, departmentId) {
      if (!find(organizationId, departmentId)) return [];
      return members.filter((item) => item.departmentId === departmentId).map((item) => ({ ...item }));
    },
    async findMember(organizationId, departmentId, personId) {
      if (!find(organizationId, departmentId)) return null;
      const member = members.find((item) => item.departmentId === departmentId && item.personId === personId);
      return member ? { ...member } : null;
    },
    async addMember(organizationId, departmentId, personId, isLeader) {
      if (!find(organizationId, departmentId)) throw new Error(`Department ${departmentId} not found.`);
      if (members.some((item) => item.departmentId === departmentId && item.personId === personId)) return;
      members.push({
        id: `dm-${++sequence}`,
        departmentId,
        personId,
        isLeader,
        personName: personId,
      });
    },
    async removeMember(organizationId, departmentId, personId) {
      if (!find(organizationId, departmentId)) return;
      const index = members.findIndex(
        (item) => item.departmentId === departmentId && item.personId === personId,
      );
      if (index >= 0) members.splice(index, 1);
    },
    async setLeader(organizationId, departmentId, personId, isLeader) {
      const member = members.find(
        (item) => item.departmentId === departmentId && item.personId === personId,
      );
      if (!member || !find(organizationId, departmentId)) return;
      member.isLeader = isLeader;
    },
    async hasModuleInAny(organizationId, departmentIds, moduleKey) {
      return departmentIds.some((id) => find(organizationId, id) && modules.get(id)?.has(moduleKey));
    },
    async listModules(organizationId, departmentId) {
      if (!find(organizationId, departmentId)) return [];
      return [...(modules.get(departmentId) ?? [])].map(
        (moduleKey): DepartmentModuleRecord => ({ moduleKey, enabled: true }),
      );
    },
    async setModule(organizationId, departmentId, moduleKey, enabled) {
      if (!find(organizationId, departmentId)) throw new Error(`Department ${departmentId} not found.`);
      const set = modules.get(departmentId) ?? new Set<string>();
      if (enabled) set.add(moduleKey);
      else set.delete(moduleKey);
      modules.set(departmentId, set);
    },
    async listFunctions(organizationId, departmentId) {
      if (!find(organizationId, departmentId)) return [];
      return [...(functions[departmentId] ?? [])];
    },
    async listPermissionGrants(organizationId, departmentId) {
      if (!find(organizationId, departmentId)) return [];
      return [];
    },
    async listExperiences(organizationId, departmentId) {
      if (!find(organizationId, departmentId)) return [];
      const memberIds = new Set(
        members.filter((item) => item.departmentId === departmentId).map((item) => item.personId),
      );
      return experiences.filter((item) => memberIds.has(item.personId)).map((item) => ({ ...item }));
    },
    async setExperience(organizationId, departmentId, personId, functionId, level) {
      if (!find(organizationId, departmentId)) throw new Error(`Department ${departmentId} not found.`);
      const existing = experiences.find(
        (item) => item.personId === personId && item.functionId === functionId,
      );
      if (existing) existing.level = level;
      else {
        experiences.push({
          personId,
          functionId,
          functionName: functionId,
          level,
        });
      }
    },
  };
}
