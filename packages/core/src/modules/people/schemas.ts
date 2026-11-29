import { z } from "zod";

export const personSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.email().transform((value) => value.toLowerCase()).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  birthday: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Birthday must be YYYY-MM-DD.")
    .refine((value) => {
      const year = Number(value.slice(0, 4));
      return year >= 1900 && Date.parse(value) <= Date.now();
    }, "Birthday must be between 1900 and today.")
    .nullable()
    .optional(),
});

export const updatePersonSchema = personSchema.partial();

export const listPeopleSchema = z.object({
  search: z.string().trim().max(120).optional(),
  departmentId: z.string().min(1).optional(),
  hasAccount: z.enum(["all", "linked", "unlinked"]).optional(),
  birthdayMonth: z.coerce.number().int().min(1).max(12).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const moodSchema = z.object({
  score: z.number().int().min(1).max(5),
  needsPrayer: z.boolean().default(false),
  needsTalk: z.boolean().default(false),
  notes: z.string().trim().max(500).optional(),
});

export const setPersonLinkSchema = z.object({
  userId: z.string().min(1).nullable(),
  force: z.boolean().default(false),
});

export type PersonInput = z.infer<typeof personSchema>;
export type UpdatePersonInput = z.infer<typeof updatePersonSchema>;
export type ListPeopleInput = z.infer<typeof listPeopleSchema>;
export type MoodInput = z.input<typeof moodSchema>;
