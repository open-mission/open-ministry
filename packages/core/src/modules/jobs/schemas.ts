import { z } from "zod";
import { isSafeDownloadUrl } from "./security";

export const jobStatusSchema = z.enum([
  "pending",
  "processing",
  "completed",
  "failed",
]);

export const jobIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9_-]+$/, "Invalid job id.");

export const listJobsSchema = z.object({
  status: jobStatusSchema.optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const downloadUrlSchema = z
  .string()
  .trim()
  .max(2000)
  .refine(isSafeDownloadUrl, "Only HTTPS UploadThing URLs are allowed.");

export type JobStatus = z.infer<typeof jobStatusSchema>;
export type ListJobsInput = z.infer<typeof listJobsSchema>;
