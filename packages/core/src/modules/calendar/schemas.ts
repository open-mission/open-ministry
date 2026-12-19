import { z } from "zod";

export const calendarScheduleSummarySchema = z.object({
  teamsAssigned: z.number().int().min(0),
  teamsTotal: z.number().int().min(0),
  status: z.enum(["empty", "partial", "complete"]),
});

/** Item agregado da agenda: evento, escala própria, indisponibilidade ou aniversário. */
export const calendarItemSchema = z
  .object({
    id: z.string(),
    type: z.enum(["event", "assignment", "unavailability", "birthday"]),
    title: z.string(),
    subtitle: z.string().nullable().optional(),
    description: z.string().nullable().optional(),
    startsAt: z.string(),
    endsAt: z.string(),
    allDay: z.boolean(),
    scheduleSummary: calendarScheduleSummarySchema.optional(),
    color: z.enum(["primary", "emerald", "amber", "purple", "blue", "rose"]),
    location: z.string().nullable().optional(),
    href: z.string().nullable().optional(),
    sequence: z.number().int().optional(),
    lastModified: z.string().nullable().optional(),
    status: z.enum(["CONFIRMED", "CANCELLED"]).optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .loose();

export type CalendarItemView = z.infer<typeof calendarItemSchema>;

export const calendarPreferencesSchema = z.object({
  weekStartsOn: z.number().int().min(0).max(6),
  timezone: z.string().min(1).max(64),
});

export const calendarBundleSchema = z.object({
  items: z.array(calendarItemSchema),
  preferences: calendarPreferencesSchema,
  canViewTeamAvailability: z.boolean(),
});

export type CalendarBundle = z.infer<typeof calendarBundleSchema>;

export const calendarRangeSchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  /** `day` | `week` | `month` | `year` | `agenda`; apenas informativo para o cliente. */
  view: z.enum(["day", "week", "month", "year", "agenda"]).optional(),
});

export type CalendarRangeInput = z.infer<typeof calendarRangeSchema>;