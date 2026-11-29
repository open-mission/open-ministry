import { z } from "zod";

export type AvailabilityPeriod = "morning" | "afternoon" | "evening";

export const periodsSchema = z.array(z.enum(["morning", "afternoon", "evening"]));

export const weeklyDaySchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  periods: periodsSchema,
  notes: z.string().trim().max(500).optional(),
});

export const saveWeeklySchema = z.object({
  days: z.array(weeklyDaySchema).min(1).max(7).superRefine((days, ctx) => {
    const seen = new Set<number>();
    for (const day of days) {
      if (seen.has(day.dayOfWeek)) {
        ctx.addIssue({ code: "custom", message: "Duplicate dayOfWeek." });
      }
      seen.add(day.dayOfWeek);
    }
  }),
  generalNotes: z.string().trim().max(1000).optional(),
});

export const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD.")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Invalid date.");

export const unavailabilitySchema = z.object({
  date: dateKeySchema,
  reason: z.string().trim().max(200).optional(),
  allDay: z.boolean().default(true),
  periods: periodsSchema.default([]),
}).refine((value) => value.allDay || value.periods.length > 0, {
  message: "Periods are required when the day is not fully blocked.",
});

export const aggregateQuerySchema = z.object({
  from: dateKeySchema,
  to: dateKeySchema,
  departmentId: z.string().min(1).optional(),
});

export type SaveWeeklyInput = z.infer<typeof saveWeeklySchema>;
export type UnavailabilityInput = z.input<typeof unavailabilitySchema>;
export type AggregateQueryInput = z.infer<typeof aggregateQuerySchema>;
