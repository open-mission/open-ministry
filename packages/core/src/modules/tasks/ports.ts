import type { ActorContext } from "../../shared/actor";
import type { Page } from "../../shared/pagination";
import type {
  TaskAuditAction,
  TaskDelegationType,
  TaskInput,
  TaskStatus,
  TaskTab,
  TaskVisibility,
} from "./schemas";

/** Minimal identity needed to decide whether a task is visible to a caller. */
export type TaskViewActor = Pick<
  ActorContext,
  "userId" | "role" | "departmentIds" | "ledDepartmentIds"
>;

export interface TaskRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly title: string;
  readonly description: string | null;
  readonly status: TaskStatus;
  readonly visibility: TaskVisibility;
  readonly delegationType: TaskDelegationType;
  readonly departmentId: string | null;
  readonly createdById: string;
  readonly assigneeId: string | null;
  readonly dueDate: Date | null;
  readonly url: string | null;
  readonly isPinned: boolean;
  readonly sortOrder: number;
  readonly completedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface TaskAuditRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly taskId: string;
  readonly actorId: string | null;
  readonly action: TaskAuditAction;
  readonly details: Record<string, unknown>;
  readonly createdAt: Date;
}

export interface CreateTaskRecordInput extends TaskInput {
  readonly createdById: string;
}

export interface CreateTaskAuditInput {
  readonly taskId: string;
  readonly actorId: string | null;
  readonly action: TaskAuditAction;
  readonly details?: Record<string, unknown>;
}

export interface TaskListFilter {
  readonly viewer: TaskViewActor;
  readonly search?: string;
  readonly status?: TaskStatus;
  readonly visibility?: TaskVisibility;
  readonly departmentId?: string;
  readonly assigneeId?: string;
  readonly tab?: TaskTab;
  readonly sort: "sortOrder" | "dueDate" | "title";
  readonly page: number;
  readonly limit: number;
}

export interface TaskAuditFilter {
  /** Visibility is enforced against the underlying task before pagination. */
  readonly viewer: TaskViewActor;
  readonly taskId?: string;
  readonly action?: TaskAuditAction;
  readonly actorId?: string;
  readonly from?: Date;
  readonly to?: Date;
  readonly page: number;
  readonly limit: number;
}

export interface TaskRepositoryPort {
  list(organizationId: string, filter: TaskListFilter): Promise<Page<TaskRecord>>;
  /** Get by id within the active tenant; `findById` is an alias used by the use cases. */
  get(organizationId: string, taskId: string): Promise<TaskRecord | null>;
  findById(organizationId: string, taskId: string): Promise<TaskRecord | null>;
  create(organizationId: string, input: CreateTaskRecordInput): Promise<TaskRecord>;
  update(organizationId: string, taskId: string, patch: Partial<TaskInput>): Promise<TaskRecord>;
  remove(organizationId: string, taskId: string): Promise<void>;
  setStatus(organizationId: string, taskId: string, status: TaskStatus): Promise<TaskRecord>;
  pin(organizationId: string, taskId: string, pinned: boolean): Promise<TaskRecord>;
  reorder(organizationId: string, orderedIds: readonly string[]): Promise<void>;
  listAudit(organizationId: string, filter: TaskAuditFilter): Promise<Page<TaskAuditRecord>>;
  createAudit(organizationId: string, input: CreateTaskAuditInput): Promise<TaskAuditRecord>;
}
