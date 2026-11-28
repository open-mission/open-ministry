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

export const attendanceSchema = z.object({
  personId: z.string().min(1),
  status: z.enum(["present", "absent", "pending"]),
});
