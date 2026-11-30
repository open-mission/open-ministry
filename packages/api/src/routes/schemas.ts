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
      username: z.string().nullable(),
      image: z.string().nullable(),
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

export const personSchema = z
  .object({
    id: z.string(),
    organizationId: z.string(),
    userId: z.string().nullable(),
    name: z.string(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
    birthday: z.string().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .openapi("Person");

export const moodSchema = z
  .object({
    id: z.string(),
    personId: z.string(),
    date: z.string(),
    score: z.number().int(),
    needsPrayer: z.boolean(),
    needsTalk: z.boolean(),
    notes: z.string().nullable(),
  })
  .openapi("Mood");

export const departmentViewSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    description: z.string().nullable(),
    hasRehearsals: z.boolean(),
    isLeader: z.boolean(),
    isMember: z.boolean(),
  })
  .openapi("DepartmentView");

export const weeklyDaySchema = z
  .object({
    dayOfWeek: z.number().int(),
    periods: z.array(z.enum(["morning", "afternoon", "evening"])),
    notes: z.string().nullable(),
    informed: z.boolean(),
    updatedAt: z.iso.datetime().nullable(),
  })
  .openapi("WeeklyDay");

export const unavailabilitySchema = z
  .object({
    id: z.string(),
    personId: z.string(),
    date: z.string(),
    reason: z.string().nullable(),
    allDay: z.boolean(),
    periods: z.array(z.enum(["morning", "afternoon", "evening"])),
  })
  .openapi("Unavailability");

export const aggregateEntrySchema = z
  .object({
    personId: z.string(),
    personName: z.string(),
    date: z.string(),
    isBlocked: z.boolean(),
    reason: z.string().nullable(),
    allDay: z.boolean(),
    periods: z.array(z.enum(["morning", "afternoon", "evening"])),
  })
  .openapi("AvailabilityEntry");

export { errorResponseSchema };
