import { z } from "zod";
import { moduleKeySchema } from "../permissions/schemas";

export const departmentSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(800).nullable().optional(),
});

export const departmentMemberSchema = z.object({
  personId: z.string().min(1),
  isLeader: z.boolean().default(false),
});

export const departmentModuleSchema = z.object({
  moduleKey: moduleKeySchema,
  enabled: z.boolean(),
});

export const experienceSchema = z.object({
  functionId: z.string().min(1),
  level: z.enum(["beginner", "intermediate", "advanced"]),
});

export type DepartmentInput = z.infer<typeof departmentSchema>;
export type DepartmentMemberInput = z.infer<typeof departmentMemberSchema>;
export type DepartmentModuleInput = z.infer<typeof departmentModuleSchema>;
export type ExperienceInput = z.infer<typeof experienceSchema>;
