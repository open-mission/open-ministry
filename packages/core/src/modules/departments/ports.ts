export interface DepartmentRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly name: string;
  readonly description: string | null;
  readonly createdAt: Date;
}

export interface DepartmentMemberRecord {
  readonly id: string;
  readonly departmentId: string;
  readonly personId: string;
  readonly isLeader: boolean;
  readonly personName: string;
}

export interface DepartmentModuleRecord {
  readonly moduleKey: string;
  readonly enabled: boolean;
}

export interface ExperienceRecord {
  readonly personId: string;
  readonly functionId: string;
  readonly functionName: string;
  readonly level: "beginner" | "intermediate" | "advanced";
}

export interface DepartmentGrantRecord {
  readonly id: string;
  readonly departmentId: string;
  readonly granteeUserId: string;
  readonly granteeName: string;
  readonly granteeEmail: string;
  readonly moduleKey: string;
  readonly action: string;
  readonly grantedByUserId: string;
  readonly createdAt: Date;
}

export interface DepartmentRepositoryPort {
  list(organizationId: string): Promise<readonly DepartmentRecord[]>;
  findById(organizationId: string, departmentId: string): Promise<DepartmentRecord | null>;
  create(organizationId: string, input: { name: string; description?: string | null }): Promise<DepartmentRecord>;
  update(organizationId: string, departmentId: string, input: { name?: string; description?: string | null }): Promise<DepartmentRecord>;
  remove(organizationId: string, departmentId: string): Promise<void>;
  listMembers(organizationId: string, departmentId: string): Promise<readonly DepartmentMemberRecord[]>;
  findMember(organizationId: string, departmentId: string, personId: string): Promise<DepartmentMemberRecord | null>;
  addMember(organizationId: string, departmentId: string, personId: string, isLeader: boolean): Promise<void>;
  removeMember(organizationId: string, departmentId: string, personId: string): Promise<void>;
  setLeader(organizationId: string, departmentId: string, personId: string, isLeader: boolean): Promise<void>;
  hasModuleInAny(organizationId: string, departmentIds: readonly string[], moduleKey: string): Promise<boolean>;
  listModules(organizationId: string, departmentId: string): Promise<readonly DepartmentModuleRecord[]>;
  setModule(organizationId: string, departmentId: string, moduleKey: string, enabled: boolean): Promise<void>;
  listFunctions(organizationId: string, departmentId: string): Promise<readonly { readonly id: string; readonly name: string }[]>;
  /** Concessões avulsas (não revogadas) dadas a usuários dentro do departamento. */
  listPermissionGrants(organizationId: string, departmentId: string): Promise<readonly DepartmentGrantRecord[]>;
  listExperiences(organizationId: string, departmentId: string): Promise<readonly ExperienceRecord[]>;
  setExperience(organizationId: string, departmentId: string, personId: string, functionId: string, level: ExperienceRecord["level"]): Promise<void>;
}
