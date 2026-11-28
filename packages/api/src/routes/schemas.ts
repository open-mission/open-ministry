import { z } from "@hono/zod-openapi";
import { errorResponseSchema, pageMetaSchema } from "../http/openapi";

export const data = <T extends z.ZodType>(schema: T) => z.object({ data: schema });
export const withMeta = <T extends z.ZodType>(schema: T) =>
  z.object({ data: schema, meta: pageMetaSchema.optional() });

export const churchRoleSchema = z.enum(["owner", "admin", "member"]).openapi("ChurchRole");

export const meSchema = z
  .object({
    user: z.object({
      id: z.string(),
      name: z.string(),
      email: z.string(),
      tourCompleted: z.boolean(),
      phone: z.string().nullable(),
      birthday: z.string().nullable(),
    }),
    context: z.object({
      organizationId: z.string().nullable(),
      organizationName: z.string().nullable(),
      role: churchRoleSchema,
      scopes: z.array(z.string()),
    }),
    organizations: z.array(
      z.object({
        organizationId: z.string(),
        organizationName: z.string(),
        role: churchRoleSchema,
      }),
    ),
    authType: z.enum(["session", "bearer", "api_key"]),
    isImpersonating: z.boolean(),
  })
  .openapi("Me");

export const invitationSchema = z
  .object({
    id: z.string(),
    organizationId: z.string(),
    organizationName: z.string(),
    email: z.string(),
    role: z.enum(["member", "admin"]),
    status: z.enum(["pending", "accepted", "canceled", "expired"]),
    expiresAt: z.iso.datetime(),
    inviterId: z.string(),
    createdAt: z.iso.datetime(),
  })
  .openapi("Invitation");

export const permissionActionSchema = z
  .object({
    key: z.string(),
    module: z.string(),
    scope: z.enum(["organization", "department", "self"]),
    delegable: z.boolean(),
  })
  .openapi("PermissionAction");

export const settingsSchema = z
  .object({
    organization: z.object({ id: z.string(), name: z.string(), slug: z.string() }),
    user: z.object({
      id: z.string(),
      email: z.string(),
      preferences: z.object({
        theme: z.enum(["system", "light", "dark"]),
        locale: z.enum(["pt-BR", "en"]),
        emailNotifications: z.boolean(),
        whatsappNotifications: z.boolean(),
      }),
    }),
    modules: z.array(z.object({ key: z.string(), enabled: z.boolean() })),
    canManage: z.boolean(),
  })
  .openapi("Settings");

export const platformOrganizationSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    slug: z.string(),
    planId: z.string().nullable(),
    memberCount: z.number(),
    createdAt: z.iso.datetime(),
  })
  .openapi("PlatformOrganization");

export const platformPlanSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    features: z.record(z.string(), z.unknown()),
  })
  .openapi("PlatformPlan");

export const whatsappProviderSchema = z
  .object({
    id: z.string(),
    organizationId: z.string(),
    instanceName: z.string(),
    managedByPlatform: z.boolean(),
    connected: z.boolean(),
    maskedToken: z.string(),
    maskedWebhookSecret: z.string(),
  })
  .openapi("WhatsappProvider");

export const auditEntrySchema = z
  .object({
    id: z.string(),
    actorUserId: z.string(),
    actorEmail: z.string(),
    action: z.string(),
    targetType: z.string(),
    targetId: z.string(),
    summary: z.string(),
    occurredAt: z.iso.datetime(),
  })
  .openapi("AuditEntry");

export const auditPageSchema = z
  .object({
    data: z.array(auditEntrySchema),
    meta: pageMetaSchema,
  })
  .openapi("AuditPage");

export const healthSchema = z
  .object({ data: z.object({ status: z.literal("ok"), service: z.string(), version: z.string() }) })
  .openapi("Health");

export { errorResponseSchema };
