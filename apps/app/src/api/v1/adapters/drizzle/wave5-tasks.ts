import "server-only";

import {
  and,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  lte,
  or,
  type SQL,
} from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  canViewTask,
  isTaskAssigneeOrCreator,
  notFoundError,
  paginate,
  systemClock,
  type ClockPort,
  type CreateTaskAuditInput,
  type CreateTaskRecordInput,
  type Page,
  type TaskAuditRecord,
  type TaskDelegationType,
  type TaskInput,
  type TaskRecord,
  type TaskRepositoryPort,
  type TaskStatus,
  type TaskVisibility,
} from "@openministry/core";

import { escapeLikePattern } from "../../helpers";

/** Wave 5 tasks adapter: tenant-scoped Drizzle implementation of TaskRepositoryPort. */

type TaskRow = typeof schema.task.$inferSelect;
/** The subset needed for mapping, also available from the audit join. */
type TaskViewRow = Pick<
  TaskRow,
  | "id"
  | "organizationId"
  | "title"
  | "description"
  | "status"
  | "scope"
  | "delegationType"
  | "departmentId"
  | "createdById"
  | "assigneeId"
  | "deadline"
  | "date"
  | "url"
  | "isPinned"
  | "sortOrder"
  | "completedAt"
  | "createdAt"
  | "updatedAt"
>;

function toTask(row: TaskViewRow): TaskRecord {
  // The legacy column `scope` is the core `visibility` field.
  const visibility: TaskVisibility =
    row.scope === "department" || row.scope === "organization" ? row.scope : "personal";
  // Legacy "single" delegation is the core "individual" mode.
  const delegationType: TaskDelegationType =
    row.delegationType === "shared" ? "shared" : "individual";
  return {
    id: row.id,
    organizationId: row.organizationId,
    title: row.title,
    description: row.description,
    status: row.status as TaskStatus,
    visibility,
    delegationType,
    departmentId: row.departmentId,
    createdById: row.createdById,
    assigneeId: row.assigneeId,
    dueDate: row.deadline ?? row.date,
    url: row.url,
    isPinned: row.isPinned,
    sortOrder: row.sortOrder,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function departmentInOrganization(organizationId: string, departmentId: string) {
  const rows = await db
    .select({ id: schema.department.id })
    .from(schema.department)
    .where(
      and(
        eq(schema.department.organizationId, organizationId),
        eq(schema.department.id, departmentId),
      ),
    )
    .limit(1);
  return Boolean(rows[0]);
}

async function memberInOrganization(organizationId: string, userId: string) {
  const rows = await db
    .select({ id: schema.member.id })
    .from(schema.member)
    .where(
      and(eq(schema.member.organizationId, organizationId), eq(schema.member.userId, userId)),
    )
    .limit(1);
  return Boolean(rows[0]);
}

async function assertTaskRefs(
  organizationId: string,
  refs: { departmentId?: string | null; assigneeId?: string | null; createdById?: string },
): Promise<void> {
  if (refs.departmentId && !(await departmentInOrganization(organizationId, refs.departmentId))) {
    throw notFoundError("Department");
  }
  if (refs.assigneeId && !(await memberInOrganization(organizationId, refs.assigneeId))) {
    throw notFoundError("Member");
  }
  if (refs.createdById && !(await memberInOrganization(organizationId, refs.createdById))) {
    throw notFoundError("Member");
  }
}

export function createDrizzleTaskRepository(
  clock: ClockPort = systemClock,
): TaskRepositoryPort {
  async function findRow(organizationId: string, taskId: string): Promise<TaskRow | null> {
    const rows = await db
      .select()
      .from(schema.task)
      .where(and(eq(schema.task.organizationId, organizationId), eq(schema.task.id, taskId)))
      .limit(1);
    return rows[0] ?? null;
  }

  async function getRecord(organizationId: string, taskId: string): Promise<TaskRecord | null> {
    const row = await findRow(organizationId, taskId);
    return row ? toTask(row) : null;
  }

  return {
    async list(organizationId, filter) {
      const conditions: SQL[] = [eq(schema.task.organizationId, organizationId)];
      if (filter.search) {
        const term = `%${escapeLikePattern(filter.search)}%`;
        conditions.push(
          or(
            ilike(schema.task.title, term),
            ilike(schema.task.description, term),
          )!,
        );
      }
      if (filter.status) conditions.push(eq(schema.task.status, filter.status));
      if (filter.visibility) conditions.push(eq(schema.task.scope, filter.visibility));
      if (filter.departmentId) {
        // Fail-closed: a department from another tenant never matches.
        if (!(await departmentInOrganization(organizationId, filter.departmentId))) {
          return paginate<TaskRecord>([], filter);
        }
        conditions.push(eq(schema.task.departmentId, filter.departmentId));
      }
      if (filter.assigneeId) {
        if (!(await memberInOrganization(organizationId, filter.assigneeId))) {
          return paginate<TaskRecord>([], filter);
        }
        conditions.push(eq(schema.task.assigneeId, filter.assigneeId));
      }

      const rows = await db
        .select()
        .from(schema.task)
        .where(and(...conditions))
        .orderBy(desc(schema.task.createdAt));

      let records = rows
        .map(toTask)
        .filter((task) => {
          const owns = isTaskAssigneeOrCreator(filter.viewer, task);
          return canViewTask(filter.viewer, task, owns);
        });

      if (filter.tab === "personal") {
        records = records.filter(
          (task) =>
            (task.visibility === "personal" && task.createdById === filter.viewer.userId) ||
            task.assigneeId === filter.viewer.userId,
        );
      } else if (filter.tab === "delegated") {
        records = records.filter(
          (task) =>
            task.createdById === filter.viewer.userId &&
            Boolean(
              (task.assigneeId && task.assigneeId !== filter.viewer.userId) ||
                task.departmentId ||
                task.visibility === "organization",
            ),
        );
      } else if (filter.tab === "department") {
        records = records.filter((task) => Boolean(task.departmentId));
      }

      records.sort((a, b) => {
        if (filter.sort === "title") return a.title.localeCompare(b.title, "pt-BR");
        if (filter.sort === "dueDate") {
          const left = a.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER;
          const right = b.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER;
          return left - right;
        }
        return a.sortOrder - b.sortOrder;
      });
      return paginate(records, filter);
    },

    async get(organizationId, taskId) {
      return getRecord(organizationId, taskId);
    },

    async findById(organizationId, taskId) {
      return getRecord(organizationId, taskId);
    },

    async create(organizationId, input: CreateTaskRecordInput) {
      await assertTaskRefs(organizationId, {
        departmentId: input.departmentId,
        assigneeId: input.assigneeId,
        createdById: input.createdById,
      });
      const existing = await db
        .select({ sortOrder: schema.task.sortOrder })
        .from(schema.task)
        .where(eq(schema.task.organizationId, organizationId));
      const nextOrder = existing.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1;
      const id = crypto.randomUUID();
      const now = clock.now();
      await db.insert(schema.task).values({
        id,
        organizationId,
        title: input.title,
        description: input.description ?? null,
        status: input.status,
        scope: input.visibility,
        delegationType: input.delegationType === "shared" ? "shared" : "individual",
        departmentId: input.departmentId ?? null,
        createdById: input.createdById,
        assigneeId: input.assigneeId ?? null,
        date: input.dueDate ?? null,
        deadline: input.dueDate ?? null,
        url: input.url ?? null,
        sortOrder: nextOrder,
        createdAt: now,
        updatedAt: now,
      });
      const task = await getRecord(organizationId, id);
      if (!task) throw new Error("Failed to create task.");
      return task;
    },

    async update(organizationId, taskId, patch: Partial<TaskInput>) {
      await assertTaskRefs(organizationId, {
        departmentId: patch.departmentId,
        assigneeId: patch.assigneeId,
      });
      const values: Partial<typeof schema.task.$inferInsert> = { updatedAt: clock.now() };
      if (patch.title !== undefined) values.title = patch.title;
      if (patch.description !== undefined) values.description = patch.description;
      if (patch.status !== undefined) values.status = patch.status;
      if (patch.visibility !== undefined) values.scope = patch.visibility;
      if (patch.delegationType !== undefined) {
        values.delegationType = patch.delegationType === "shared" ? "shared" : "individual";
      }
      if (patch.departmentId !== undefined) values.departmentId = patch.departmentId;
      if (patch.assigneeId !== undefined) values.assigneeId = patch.assigneeId;
      if (patch.dueDate !== undefined) {
        values.deadline = patch.dueDate;
        values.date = patch.dueDate;
      }
      if (patch.url !== undefined) values.url = patch.url;
      const updated = await db
        .update(schema.task)
        .set(values)
        .where(and(eq(schema.task.organizationId, organizationId), eq(schema.task.id, taskId)))
        .returning({ id: schema.task.id });
      if (!updated[0]) throw notFoundError("Task");
      const task = await getRecord(organizationId, taskId);
      if (!task) throw notFoundError("Task");
      return task;
    },

    async remove(organizationId, taskId) {
      await db
        .delete(schema.task)
        .where(and(eq(schema.task.organizationId, organizationId), eq(schema.task.id, taskId)));
    },

    async setStatus(organizationId, taskId, status: TaskStatus) {
      const now = clock.now();
      const updated = await db
        .update(schema.task)
        .set({
          status,
          completedAt: status === "completed" ? now : null,
          updatedAt: now,
        })
        .where(and(eq(schema.task.organizationId, organizationId), eq(schema.task.id, taskId)))
        .returning({ id: schema.task.id });
      if (!updated[0]) throw notFoundError("Task");
      const task = await getRecord(organizationId, taskId);
      if (!task) throw notFoundError("Task");
      return task;
    },

    async pin(organizationId, taskId, pinned) {
      const updated = await db
        .update(schema.task)
        .set({ isPinned: pinned, updatedAt: clock.now() })
        .where(and(eq(schema.task.organizationId, organizationId), eq(schema.task.id, taskId)))
        .returning({ id: schema.task.id });
      if (!updated[0]) throw notFoundError("Task");
      const task = await getRecord(organizationId, taskId);
      if (!task) throw notFoundError("Task");
      return task;
    },

    async reorder(organizationId, orderedIds) {
      const ids = [...new Set(orderedIds)];
      if (ids.length === 0) return;
      // inArray is never called with an empty list.
      const existing = await db
        .select({ id: schema.task.id })
        .from(schema.task)
        .where(
          and(eq(schema.task.organizationId, organizationId), inArray(schema.task.id, ids)),
        );
      const allowed = new Set(existing.map((row) => row.id));
      await Promise.all(
        ids.map((id, index) =>
          allowed.has(id)
            ? db
                .update(schema.task)
                .set({ sortOrder: index, updatedAt: clock.now() })
                .where(
                  and(eq(schema.task.organizationId, organizationId), eq(schema.task.id, id)),
                )
            : Promise.resolve(),
        ),
      );
    },

    async listAudit(organizationId, filter) {
      const conditions: SQL[] = [
        eq(schema.taskAuditLog.organizationId, organizationId),
        eq(schema.task.organizationId, organizationId),
      ];
      if (filter.taskId) conditions.push(eq(schema.taskAuditLog.taskId, filter.taskId));
      if (filter.action) conditions.push(eq(schema.taskAuditLog.action, filter.action));
      if (filter.actorId) conditions.push(eq(schema.taskAuditLog.actorId, filter.actorId));
      if (filter.from) conditions.push(gte(schema.taskAuditLog.createdAt, filter.from));
      if (filter.to) conditions.push(lte(schema.taskAuditLog.createdAt, filter.to));

      // The task join is organization-scoped and drives visibility before pagination.
      const rows = await db
        .select({
          id: schema.taskAuditLog.id,
          organizationId: schema.taskAuditLog.organizationId,
          taskId: schema.taskAuditLog.taskId,
          actorId: schema.taskAuditLog.actorId,
          action: schema.taskAuditLog.action,
          details: schema.taskAuditLog.details,
          createdAt: schema.taskAuditLog.createdAt,
          task: {
            id: schema.task.id,
            organizationId: schema.task.organizationId,
            title: schema.task.title,
            description: schema.task.description,
            status: schema.task.status,
            scope: schema.task.scope,
            delegationType: schema.task.delegationType,
            departmentId: schema.task.departmentId,
            createdById: schema.task.createdById,
            assigneeId: schema.task.assigneeId,
            deadline: schema.task.deadline,
            date: schema.task.date,
            url: schema.task.url,
            isPinned: schema.task.isPinned,
            sortOrder: schema.task.sortOrder,
            completedAt: schema.task.completedAt,
            createdAt: schema.task.createdAt,
            updatedAt: schema.task.updatedAt,
          },
        })
        .from(schema.taskAuditLog)
        .innerJoin(schema.task, eq(schema.task.id, schema.taskAuditLog.taskId))
        .where(and(...conditions))
        .orderBy(desc(schema.taskAuditLog.createdAt));

      const visible = rows.flatMap((row) => {
        const task = toTask(row.task);
        const owns = isTaskAssigneeOrCreator(filter.viewer, task);
        if (!canViewTask(filter.viewer, task, owns)) return [];
        return [
          {
            id: row.id,
            organizationId: row.organizationId,
            taskId: row.taskId,
            actorId: row.actorId,
            action: row.action as TaskAuditRecord["action"],
            details: (row.details ?? {}) as Record<string, unknown>,
            createdAt: row.createdAt,
          },
        ];
      });
      return paginate(visible, filter);
    },

    async createAudit(organizationId, input: CreateTaskAuditInput) {
      if (input.actorId && !(await memberInOrganization(organizationId, input.actorId))) {
        throw notFoundError("Member");
      }
      const task = await findRow(organizationId, input.taskId);
      if (!task) throw notFoundError("Task");
      const row: TaskAuditRecord = {
        id: crypto.randomUUID(),
        organizationId,
        taskId: input.taskId,
        actorId: input.actorId,
        action: input.action,
        details: input.details ?? {},
        createdAt: clock.now(),
      };
      await db.insert(schema.taskAuditLog).values(row);
      return row;
    },
  };
}

/** Exported for hosts that use the narrower list signature directly. */
export type TaskPage = Page<TaskRecord>;
