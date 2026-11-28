import { z } from "zod";
import { isSafeDownloadUrl } from "../jobs/security";

export const mediaIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9_-]+$/, "Invalid media id.");

export const listMediaSchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const mediaUrlSchema = z
  .string()
  .trim()
  .max(2000)
  .refine(isSafeDownloadUrl, "Only HTTPS UploadThing URLs are allowed.");

export type ListMediaInput = z.infer<typeof listMediaSchema>;
