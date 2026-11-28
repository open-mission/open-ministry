import { z } from "zod";

export const TASK_STATUSES = ["todo", "in_progress", "completed", "canceled"] as const;
export const TASK_VISIBILITIES = ["personal", "department", "organization"] as const;
export const TASK_DELEGATION_TYPES = ["individual", "shared"] as const;
export const TASK_TABS = ["all", "personal", "delegated", "department"] as const;
export const TASK_AUDIT_ACTIONS = [
  "created",
  "updated",
  "status_changed",
  "pinned",
  "unpinned",
  "reordered",
  "deleted",
] as const;

/** Only http(s) links — blocks javascript:, data: and other dangerous schemes. */
export const httpTaskUrlSchema = z.string().trim().max(500).refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}, "Only http(s) URLs are allowed.");

export const taskStatusSchema = z.enum(TASK_STATUSES);
export const taskVisibilitySchema = z.enum(TASK_VISIBILITIES);
export const taskDelegationTypeSchema = z.enum(TASK_DELEGATION_TYPES);
export const taskAuditActionSchema = z.enum(TASK_AUDIT_ACTIONS);

const taskFields = {
  title: z.string().trim().min(1).max(160),
  description: z.string().max(10000).nullable().optional(),
  status: taskStatusSchema.default("todo"),
  visibility: taskVisibilitySchema.default("personal"),
  /** "individual" = only the creator/assignee and the department leader; "shared" = the whole team. */
  delegationType: taskDelegationTypeSchema.default("shared"),
  departmentId: z.string().min(1).nullable().optional(),
  assigneeId: z.string().min(1).nullable().optional(),
  dueDate: z.coerce.date().nullable().optional(),
  url: httpTaskUrlSchema.nullable().optional(),
};

const requireDepartment = <T extends { visibility?: string; departmentId?: string | null }>(
  value: T,
  ctx: z.RefinementCtx,
): void => {
  if (value.visibility === "department" && !value.departmentId) {
    ctx.addIssue({
      code: "custom",
      path: ["departmentId"],
      message: "Department tasks require a departmentId.",
    });
  }
};

export const taskSchema = z.object(taskFields).superRefine(requireDepartment);

/** Patches are validated again after being merged with the stored task in the use case. */
export const updateTaskSchema = z.object(taskFields).partial();

export const setTaskStatusSchema = z.object({
  status: taskStatusSchema,
});

export const pinTaskSchema = z.object({
  pinned: z.boolean(),
});

export const reorderTasksSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1).max(500),
});

export const listTasksSchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: taskStatusSchema.optional(),
  visibility: taskVisibilitySchema.optional(),
  departmentId: z.string().min(1).optional(),
  assigneeId: z.string().min(1).optional(),
  tab: z.enum(TASK_TABS).optional(),
  sort: z.enum(["sortOrder", "dueDate", "title"]).default("sortOrder"),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const listTaskAuditSchema = z.object({
  taskId: z.string().min(1).optional(),
  action: taskAuditActionSchema.optional(),
  actorId: z.string().min(1).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type TaskVisibility = z.infer<typeof taskVisibilitySchema>;
export type TaskDelegationType = z.infer<typeof taskDelegationTypeSchema>;
export type TaskAuditAction = z.infer<typeof taskAuditActionSchema>;
export type TaskTab = (typeof TASK_TABS)[number];
export type TaskInput = z.infer<typeof taskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type ListTasksInput = z.infer<typeof listTasksSchema>;
export type ListTaskAuditInput = z.infer<typeof listTaskAuditSchema>;
