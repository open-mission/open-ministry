import { z } from "zod";

export const assignSchema = z.object({
  eventId: z.string().min(1),
  departmentId: z.string().min(1),
  functionId: z.string().min(1),
  personId: z.string().min(1),
});

export const respondSchema = z.object({
  assignmentId: z.string().min(1),
  status: z.enum(["confirmed", "declined"]),
  note: z.string().trim().max(300).optional(),
});

export const substitutionSchema = z.object({
  assignmentId: z.string().min(1),
  candidatePersonId: z.string().min(1).optional(),
});

export const answerSubstitutionSchema = z.object({
  requestId: z.string().min(1),
  status: z.enum(["accepted", "declined", "canceled"]),
  note: z.string().trim().max(300).optional(),
});

export const monthlyQuerySchema = z.object({
  from: z.coerce.date(),
  to: z.coerce.date(),
});
