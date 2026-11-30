import { z } from "zod";

export const rehearsalSchema = z.object({
  departmentId: z.string().min(1),
  title: z.string().trim().min(1).max(160),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  songIds: z.array(z.string().min(1)).max(100).default([]),
}).refine((value) => value.endsAt > value.startsAt, {
  message: "endsAt must be after startsAt.",
});

export const updateRehearsalSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  startsAt: z.coerce.date().optional(),
  endsAt: z.coerce.date().optional(),
  songIds: z.array(z.string().min(1)).max(100).optional(),
}).refine(
  (value) => !value.startsAt || !value.endsAt || value.endsAt > value.startsAt,
  { message: "endsAt must be after startsAt." },
);

export const rehearsalAlertChannelSchema = z.enum([
  "in_app",
  "push",
  "whatsapp",
  "email",
]);

export const rehearsalAlertRuleInputSchema = z.object({
  id: z.string().min(1).nullish(),
  label: z.string().trim().min(1).max(120),
  triggerType: z.enum(["offset_minutes", "day_of_at_time"]),
  offsetMinutes: z.number().int().min(0).max(60 * 24 * 30).nullish(),
  timeOfDay: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullish(),
  channels: z.array(rehearsalAlertChannelSchema).min(1).max(4),
  enabled: z.boolean().default(true),
});

export const saveRehearsalAlertsSchema = z.object({
  rules: z.array(rehearsalAlertRuleInputSchema).min(1).max(20),
});

export const attendanceSchema = z.object({
  personId: z.string().min(1),
  status: z.enum(["present", "absent", "pending"]),
});
