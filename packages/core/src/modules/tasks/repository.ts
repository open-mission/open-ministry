import type { ClockPort } from "../../shared/clock";
import { paginate, type Page } from "../../shared/pagination";
import { canViewTask, isTaskAssigneeOrCreator } from "./policy";
import type {
  CreateTaskAuditInput,
  CreateTaskRecordInput,
  TaskAuditRecord,
  TaskRecord,
  TaskRepositoryPort,
} from "./ports";
import type { TaskInput } from "./schemas";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };
type TaskRow = Mutable<TaskRecord>;
type AuditRow = Mutable<TaskAuditRecord>;

const clone = <T>(value: T): T => ({ ...value });

/** In-memory tenant-isolated adapter; production hosts inject a Drizzle adapter. */
export function createInMemoryTaskRepository(clock: ClockPort): TaskRepositoryPort {
  const tasks: TaskRow[] = [];
  const archived: TaskRow[] = [];
  const audits: AuditRow[] = [];
  let sequence = 0;

  const scoped = (organizationId: string, taskId: string): TaskRow | undefined =>
    tasks.find((item) => item.organizationId === organizationId && item.id === taskId);

  const knownTask = (organizationId: string, taskId: string): TaskRow | undefined =>
    scoped(organizationId, taskId) ??
    archived.find((item) => item.organizationId === organizationId && item.id === taskId);

  const getById = async (organizationId: string, taskId: string): Promise<TaskRecord | null> => {
    const task = scoped(organizationId, taskId);
    return task ? clone(task) : null;
  };

  return {
    async list(organizationId, filter) {
      const viewer = filter.viewer;
      let rows = tasks.filter((item) => {
        if (item.organizationId !== organizationId) return false;
        const owns = isTaskAssigneeOrCreator(viewer, item);
        return canViewTask(viewer, item, owns);
      });

      if (filter.search) {
        const term = filter.search.toLowerCase();
        rows = rows.filter(
          (item) =>
            item.title.toLowerCase().includes(term) ||
            (item.description ?? "").toLowerCase().includes(term),
        );
      }
      if (filter.status) rows = rows.filter((item) => item.status === filter.status);
      if (filter.visibility) rows = rows.filter((item) => item.visibility === filter.visibility);
      if (filter.departmentId) rows = rows.filter((item) => item.departmentId === filter.departmentId);
      if (filter.assigneeId) rows = rows.filter((item) => item.assigneeId === filter.assigneeId);
      if (filter.tab === "personal") {
        rows = rows.filter(
          (item) =>
            (item.visibility === "personal" && item.createdById === viewer.userId) ||
            item.assigneeId === viewer.userId,
        );
      } else if (filter.tab === "delegated") {
        rows = rows.filter(
          (item) =>
            item.createdById === viewer.userId &&
            Boolean(
              (item.assigneeId && item.assigneeId !== viewer.userId) ||
                item.departmentId ||
                item.visibility === "organization",
            ),
        );
      } else if (filter.tab === "department") {
        rows = rows.filter((item) => Boolean(item.departmentId));
      }

      rows.sort((a, b) => {
        if (filter.sort === "title") return a.title.localeCompare(b.title, "pt-BR");
        if (filter.sort === "dueDate") {
          const left = a.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER;
          const right = b.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER;
          return left - right;
        }
        return a.sortOrder - b.sortOrder;
      });
      return paginate(rows.map(clone), { page: filter.page, limit: filter.limit }) as Page<TaskRecord>;
    },

    async get(organizationId, taskId) {
      return getById(organizationId, taskId);
    },

    async findById(organizationId, taskId) {
      return getById(organizationId, taskId);
    },

    async create(organizationId, input: CreateTaskRecordInput) {
      const nextOrder =
        Math.max(-1, ...tasks.filter((item) => item.organizationId === organizationId).map((item) => item.sortOrder)) + 1;
      const now = clock.now();
      const row: TaskRow = {
        id: `task-${++sequence}`,
        organizationId,
        title: input.title,
        description: input.description ?? null,
        status: input.status,
        visibility: input.visibility,
        delegationType: input.delegationType,
        departmentId: input.departmentId ?? null,
        createdById: input.createdById,
        assigneeId: input.assigneeId ?? null,
        dueDate: input.dueDate ?? null,
        url: input.url ?? null,
        isPinned: false,
        sortOrder: nextOrder,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      tasks.push(row);
      return clone(row);
    },

    async update(organizationId, taskId, patch: Partial<TaskInput>) {
      const task = scoped(organizationId, taskId);
      if (!task) throw new Error("Task not found.");
      Object.assign(task, patch, { updatedAt: clock.now() });
      return clone(task);
    },

    async remove(organizationId, taskId) {
      const index = tasks.findIndex((item) => item.organizationId === organizationId && item.id === taskId);
      if (index >= 0) {
        archived.push(clone(tasks[index]));
        tasks.splice(index, 1);
      }
    },

    async setStatus(organizationId, taskId, status) {
      const task = scoped(organizationId, taskId);
      if (!task) throw new Error("Task not found.");
      Object.assign(task, {
        status,
        completedAt: status === "completed" ? clock.now() : null,
        updatedAt: clock.now(),
      });
      return clone(task);
    },

    async pin(organizationId, taskId, pinned) {
      const task = scoped(organizationId, taskId);
      if (!task) throw new Error("Task not found.");
      Object.assign(task, { isPinned: pinned, updatedAt: clock.now() });
      return clone(task);
    },

    async reorder(organizationId, orderedIds) {
      for (const [index, id] of orderedIds.entries()) {
        const task = scoped(organizationId, id);
        if (task) task.sortOrder = index;
      }
    },

    async listAudit(organizationId, filter) {
      const viewer = filter.viewer;
      let rows = audits.filter((item) => {
        if (item.organizationId !== organizationId) return false;
        const task = knownTask(organizationId, item.taskId);
        if (!task) return false;
        const owns = isTaskAssigneeOrCreator(viewer, task);
        return canViewTask(viewer, task, owns);
      });
      if (filter.taskId) rows = rows.filter((item) => item.taskId === filter.taskId);
      if (filter.action) rows = rows.filter((item) => item.action === filter.action);
      if (filter.actorId) rows = rows.filter((item) => item.actorId === filter.actorId);
      if (filter.from) rows = rows.filter((item) => item.createdAt >= filter.from!);
      if (filter.to) rows = rows.filter((item) => item.createdAt <= filter.to!);
      rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return paginate(
        rows.map((item) => ({ ...item, details: { ...item.details } })),
        { page: filter.page, limit: filter.limit },
      ) as Page<TaskAuditRecord>;
    },

    async createAudit(organizationId, input: CreateTaskAuditInput) {
      const row: AuditRow = {
        id: `task-audit-${++sequence}`,
        organizationId,
        taskId: input.taskId,
        actorId: input.actorId,
        action: input.action,
        details: { ...(input.details ?? {}) },
        createdAt: clock.now(),
      };
      audits.push(row);
      return clone(row);
    },
  };
}
