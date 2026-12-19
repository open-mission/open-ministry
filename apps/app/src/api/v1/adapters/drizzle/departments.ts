import "server-only";

import { and, eq, inArray, isNull } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import type {
  DepartmentMemberRecord,
  DepartmentModuleRecord,
  DepartmentRepositoryPort,
  ExperienceRecord,
} from "@openministry/core";

const scopedDepartment = (organizationId: string, departmentId: string) =>
  and(
    eq(schema.department.organizationId, organizationId),
    eq(schema.department.id, departmentId),
  );

async function assertDepartment(organizationId: string, departmentId: string): Promise<void> {
  const rows = await db
    .select({ id: schema.department.id })
    .from(schema.department)
    .where(scopedDepartment(organizationId, departmentId))
    .limit(1);
  if (!rows[0]) throw new Error(`Department ${departmentId} not found in organization.`);
}

export function createDrizzleDepartmentRepository(): DepartmentRepositoryPort {
  return {
    async list(organizationId) {
      return db
        .select()
        .from(schema.department)
        .where(eq(schema.department.organizationId, organizationId))
        .orderBy(schema.department.name);
    },
    async findById(organizationId, departmentId) {
      const rows = await db
        .select()
        .from(schema.department)
        .where(scopedDepartment(organizationId, departmentId))
        .limit(1);
      return rows[0] ?? null;
    },
    async create(organizationId, input) {
      const id = crypto.randomUUID();
      await db.insert(schema.department).values({
        id,
        organizationId,
        name: input.name,
        description: input.description ?? null,
      });
      const rows = await db
        .select()
        .from(schema.department)
        .where(scopedDepartment(organizationId, id))
        .limit(1);
      if (!rows[0]) throw new Error("Failed to create department.");
      return rows[0];
    },
    async update(organizationId, departmentId, input) {
      const patch: { name?: string; description?: string | null } = {};
      if (input.name !== undefined) patch.name = input.name;
      if (input.description !== undefined) patch.description = input.description;
      await db.update(schema.department).set(patch).where(scopedDepartment(organizationId, departmentId));
      const rows = await db
        .select()
        .from(schema.department)
        .where(scopedDepartment(organizationId, departmentId))
        .limit(1);
      if (!rows[0]) throw new Error(`Department ${departmentId} not found.`);
      return rows[0];
    },
    async remove(organizationId, departmentId) {
      await db.delete(schema.department).where(scopedDepartment(organizationId, departmentId));
    },
    async listMembers(organizationId, departmentId) {
      await assertDepartment(organizationId, departmentId);
      const rows = await db
        .select({
          id: schema.departmentMember.id,
          departmentId: schema.departmentMember.departmentId,
          personId: schema.departmentMember.personId,
          isLeader: schema.departmentMember.isLeader,
          personName: schema.person.name,
        })
        .from(schema.departmentMember)
        .innerJoin(schema.department, eq(schema.department.id, schema.departmentMember.departmentId))
        .innerJoin(schema.person, eq(schema.person.id, schema.departmentMember.personId))
        .where(
          and(
            scopedDepartment(organizationId, departmentId),
            eq(schema.person.organizationId, organizationId),
          ),
        );
      return rows as readonly DepartmentMemberRecord[];
    },
    async findMember(organizationId, departmentId, personId) {
      const rows = await db
        .select({
          id: schema.departmentMember.id,
          departmentId: schema.departmentMember.departmentId,
          personId: schema.departmentMember.personId,
          isLeader: schema.departmentMember.isLeader,
          personName: schema.person.name,
        })
        .from(schema.departmentMember)
        .innerJoin(schema.department, eq(schema.department.id, schema.departmentMember.departmentId))
        .innerJoin(schema.person, eq(schema.person.id, schema.departmentMember.personId))
        .where(
          and(
            scopedDepartment(organizationId, departmentId),
            eq(schema.departmentMember.personId, personId),
            eq(schema.person.organizationId, organizationId),
          ),
        )
        .limit(1);
      return (rows[0] as DepartmentMemberRecord | undefined) ?? null;
    },
    async addMember(organizationId, departmentId, personId, isLeader) {
      await assertDepartment(organizationId, departmentId);
      const person = await db
        .select({ id: schema.person.id })
        .from(schema.person)
        .where(and(eq(schema.person.organizationId, organizationId), eq(schema.person.id, personId)))
        .limit(1);
      if (!person[0]) throw new Error("Person does not belong to this organization.");
      await db
        .insert(schema.departmentMember)
        .values({ id: crypto.randomUUID(), departmentId, personId, isLeader })
        .onConflictDoNothing();
    },
    async removeMember(organizationId, departmentId, personId) {
      const member = await this.findMember(organizationId, departmentId, personId);
      if (!member) return;
      await db
        .delete(schema.departmentMember)
        .where(and(eq(schema.departmentMember.id, member.id), eq(schema.departmentMember.departmentId, departmentId)));
    },
    async setLeader(organizationId, departmentId, personId, isLeader) {
      const member = await this.findMember(organizationId, departmentId, personId);
      if (!member) return;
      await db
        .update(schema.departmentMember)
        .set({ isLeader })
        .where(and(eq(schema.departmentMember.id, member.id), eq(schema.departmentMember.departmentId, departmentId)));
    },
    async hasModuleInAny(organizationId, departmentIds, moduleKey) {
      if (!departmentIds.length) return false;
      const [match] = await db
        .select({ id: schema.department.id })
        .from(schema.departmentModule)
        .innerJoin(schema.department, eq(schema.department.id, schema.departmentModule.departmentId))
        .where(and(
          eq(schema.department.organizationId, organizationId),
          inArray(schema.department.id, [...departmentIds]),
          eq(schema.departmentModule.moduleKey, moduleKey),
        ))
        .limit(1);
      return Boolean(match);
    },
    async listModules(organizationId, departmentId): Promise<readonly DepartmentModuleRecord[]> {
      await assertDepartment(organizationId, departmentId);
      const rows = await db
        .select({ moduleKey: schema.departmentModule.moduleKey })
        .from(schema.departmentModule)
        .innerJoin(schema.department, eq(schema.department.id, schema.departmentModule.departmentId))
        .where(
          and(scopedDepartment(organizationId, departmentId), eq(schema.departmentModule.departmentId, departmentId)),
        );
      return rows.map((row): DepartmentModuleRecord => ({ moduleKey: row.moduleKey, enabled: true }));
    },
    async setModule(organizationId, departmentId, moduleKey, enabled) {
      await assertDepartment(organizationId, departmentId);
      if (enabled) {
        await db
          .insert(schema.departmentModule)
          .values({ id: crypto.randomUUID(), departmentId, moduleKey })
          .onConflictDoNothing();
      } else {
        await db
          .delete(schema.departmentModule)
          .where(and(eq(schema.departmentModule.departmentId, departmentId), eq(schema.departmentModule.moduleKey, moduleKey)));
      }
    },
    async listFunctions(organizationId, departmentId) {
      await assertDepartment(organizationId, departmentId);
      return db
        .select({ id: schema.departmentFunction.id, name: schema.departmentFunction.name })
        .from(schema.departmentFunction)
        .where(eq(schema.departmentFunction.departmentId, departmentId));
    },
    async listPermissionGrants(organizationId, departmentId) {
      await assertDepartment(organizationId, departmentId);
      const rows = await db.query.departmentPermissionGrant.findMany({
        where: and(
          eq(schema.departmentPermissionGrant.organizationId, organizationId),
          eq(schema.departmentPermissionGrant.departmentId, departmentId),
          isNull(schema.departmentPermissionGrant.revokedAt),
        ),
        with: {
          granteeUser: { columns: { name: true, email: true } },
        },
      });
      return rows.map((row) => ({
        id: row.id,
        departmentId: row.departmentId,
        granteeUserId: row.granteeUserId,
        granteeName: row.granteeUser?.name ?? "Membro",
        granteeEmail: row.granteeUser?.email ?? "",
        moduleKey: row.moduleKey,
        action: row.action,
        grantedByUserId: row.grantedByUserId,
        createdAt: row.createdAt,
      }));
    },
    async listExperiences(organizationId, departmentId): Promise<readonly ExperienceRecord[]> {
      await assertDepartment(organizationId, departmentId);
      const rows = await db
        .select({
          personId: schema.departmentMember.personId,
          functionId: schema.departmentFunction.id,
          functionName: schema.departmentFunction.name,
          level: schema.departmentMemberFunction.experienceLevel,
        })
        .from(schema.departmentMemberFunction)
        .innerJoin(
          schema.departmentMember,
          eq(schema.departmentMember.id, schema.departmentMemberFunction.departmentMemberId),
        )
        .innerJoin(schema.department, eq(schema.department.id, schema.departmentMember.departmentId))
        .innerJoin(schema.departmentFunction, eq(schema.departmentFunction.id, schema.departmentMemberFunction.functionId))
        .where(and(scopedDepartment(organizationId, departmentId), eq(schema.departmentFunction.departmentId, departmentId)));
      return rows.map((row) => ({ ...row, level: row.level as ExperienceRecord["level"] }));
    },
    async setExperience(organizationId, departmentId, personId, functionId, level) {
      await assertDepartment(organizationId, departmentId);
      const member = await this.findMember(organizationId, departmentId, personId);
      if (!member) throw new Error("Member does not belong to this department.");
      const fn = await db
        .select({ id: schema.departmentFunction.id })
        .from(schema.departmentFunction)
        .where(
          and(eq(schema.departmentFunction.id, functionId), eq(schema.departmentFunction.departmentId, departmentId)),
        )
        .limit(1);
      if (!fn[0]) throw new Error("Function does not belong to this department.");
      await db
        .insert(schema.departmentMemberFunction)
        .values({
          id: crypto.randomUUID(),
          departmentMemberId: member.id,
          functionId,
          experienceLevel: level,
        })
        .onConflictDoUpdate({
          target: [
            schema.departmentMemberFunction.departmentMemberId,
            schema.departmentMemberFunction.functionId,
          ],
          set: { experienceLevel: level },
        });
    },
  };
}
