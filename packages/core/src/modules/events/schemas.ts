import { z } from "zod";

export const eventKindSchema = z.enum(["service", "event", "rehearsal"]);
export const recurrenceSchema = z.enum([
  "none",
  "weekly",
  "biweekly",
  "monthly",
  "monthly_nth_weekday",
  "custom",
]);

const eventFields = z.object({
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional(),
  kind: eventKindSchema.default("service"),
  location: z.string().trim().max(120).optional(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  recurrence: recurrenceSchema.default("none"),
  recurrenceInterval: z.number().int().min(-1).max(12).default(1),
  recurrenceEndsAt: z.coerce.date().optional(),
  departmentIds: z.array(z.string().min(1)).default([]),
});

export const eventSchema = eventFields.refine((value) => value.endsAt > value.startsAt, {
  message: "endsAt must be after startsAt.",
});

export const updateEventSchema = eventFields.partial().extend({
  scope: z.enum(["single", "series"]).default("single"),
});

export const listEventsSchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  kind: eventKindSchema.optional(),
  departmentId: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export type EventInput = z.infer<typeof eventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type ListEventsInput = z.infer<typeof listEventsSchema>;
