import { z } from "zod";

export const planItemSchema = z.object({
  id: z.string().optional(),
  type: z.enum(["header", "item"]),
  sectionId: z.string().nullable().optional(),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional(),
  passage: z.string().trim().max(120).nullable().optional(),
  passageNote: z.string().trim().max(500).nullable().optional(),
  durationSeconds: z.number().int().min(0).default(0),
  order: z.number().int().min(0).optional(),
  personId: z.string().nullable().optional(),
  customResponsible: z.string().trim().max(120).nullable().optional(),
  songId: z.string().nullable().optional(),
});

export const reorderSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1),
});

export const templateSchema = z.object({
  name: z.string().trim().min(1).max(120),
});

export const importPlanSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  items: z.array(planItemSchema).max(500),
});

export const shareSchema = z.object({
  enabled: z.boolean(),
  allowPdf: z.boolean().default(true),
  regenerate: z.boolean().default(false),
});

export const pdfRequestSchema = z.object({
  eventId: z.string().min(1),
});

export type PlanItemInput = z.input<typeof planItemSchema>;
export type ImportPlanInput = z.infer<typeof importPlanSchema>;
export type ShareInput = z.infer<typeof shareSchema>;
