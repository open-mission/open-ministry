import { z } from "zod";

export const languageSchema = z
  .string()
  .trim()
  .min(2)
  .max(10)
  .regex(/^[a-zA-Z]{2,3}(-[a-zA-Z]{2,4})?$/, "Invalid language tag.");

export const verseQuerySchema = z.object({
  reference: z.string().trim().min(1).max(120).optional(),
  language: languageSchema.optional(),
});

export type VerseQuery = z.infer<typeof verseQuerySchema>;
