import { z } from "zod";
import { PLATFORM_STATEMENTS } from "../permissions/platform-policy";

export const platformStatementSchema = z.enum(PLATFORM_STATEMENTS);

export const updatePlanSchema = z.object({
  organizationId: z.string().min(1),
  planId: z.string().min(1),
  featureOverrides: z.record(z.string(), z.unknown()).optional(),
  notes: z.string().max(2000).optional(),
});

export const whatsappProviderSchema = z.object({
  organizationId: z.string().min(1),
  instanceName: z.string().min(1).max(120),
  managedByPlatform: z.boolean(),
  instanceToken: z.string().min(1).optional(),
  webhookSecret: z.string().min(1).optional(),
});

export const impersonateSchema = z.object({
  targetUserId: z.string().min(1),
});

export const listAuditLogsSchema = z.object({
  action: z.string().optional(),
  actorUserId: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;
export type WhatsappProviderInput = z.infer<typeof whatsappProviderSchema>;
export type ListAuditLogsInput = z.infer<typeof listAuditLogsSchema>;
