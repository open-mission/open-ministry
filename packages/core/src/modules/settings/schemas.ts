import { z } from "zod";

/** Preferências de notificação do próprio usuário (push/email/WhatsApp). */
export const pushPreferenceSchema = z.object({
  isSubscribed: z.boolean(),
  subscriptions: z.number().int().min(0),
  publicKey: z.string(),
  configured: z.boolean(),
});

export const notificationPreferenceSchema = z.object({
  email: z.boolean(),
  whatsapp: z.boolean(),
  push: pushPreferenceSchema,
});

export const notificationPreferencePatchSchema = z
  .object({
    email: z.boolean().optional(),
    whatsapp: z.boolean().optional(),
  })
  .refine((value) => value.email !== undefined || value.whatsapp !== undefined, {
    message: "Informe ao menos uma preferência (email ou whatsapp).",
  });

export type NotificationPreferenceInput = z.infer<typeof notificationPreferenceSchema>;
export type NotificationPreferencePatch = z.infer<typeof notificationPreferencePatchSchema>;

/** Preferências do calendário pessoal (início da semana e fuso). */
export const calendarPreferenceSchema = z.object({
  weekStartsOn: z.number().int().min(0).max(6),
  timezone: z.string().min(1).max(64),
});

export type CalendarPreferenceInput = z.infer<typeof calendarPreferenceSchema>;

export const calendarFeedSchema = z.object({
  id: z.string(),
  label: z.string().nullable(),
  includeServices: z.boolean(),
  includeRehearsals: z.boolean(),
  includeDepartmentEvents: z.boolean(),
  includeAssignments: z.boolean(),
  lastUsedAt: z.string().nullable(),
  createdAt: z.string(),
});

export const calendarFeedTokenSchema = z.object({
  feed: calendarFeedSchema,
  /** Exibido apenas na criação: o banco guarda só o hash do token. */
  token: z.string(),
  url: z.string(),
});

export type CalendarFeedRecord = z.infer<typeof calendarFeedSchema>;
export type CalendarFeedToken = z.infer<typeof calendarFeedTokenSchema>;

const calendarFeedFlagsShape = {
  includeServices: z.boolean().optional(),
  includeRehearsals: z.boolean().optional(),
  includeDepartmentEvents: z.boolean().optional(),
  includeAssignments: z.boolean().optional(),
};

export const createCalendarFeedSchema = z.object({
  label: z.string().trim().max(80).optional(),
  ...calendarFeedFlagsShape,
});

export const updateCalendarFeedSchema = z
  .object({
    label: z.string().trim().max(80).nullable().optional(),
    /** Gera um novo token e invalida o anterior. */
    rotate: z.boolean().optional(),
    ...calendarFeedFlagsShape,
  })
  .refine(
    (value) =>
      value.label !== undefined ||
      value.rotate === true ||
      value.includeServices !== undefined ||
      value.includeRehearsals !== undefined ||
      value.includeDepartmentEvents !== undefined ||
      value.includeAssignments !== undefined,
    { message: "Informe label, rotate ou ao menos um filtro." },
  );

export const sessionSchema = z.object({
  id: z.string(),
  userAgent: z.string().nullable(),
  ipAddress: z.string().nullable(),
  createdAt: z.string(),
  isCurrent: z.boolean(),
});

export type SessionRecord = z.infer<typeof sessionSchema>;

export const passkeySchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  deviceType: z.string().nullable(),
  backedUp: z.boolean(),
  createdAt: z.string().nullable(),
});

export type PasskeyRecord = z.infer<typeof passkeySchema>;

/** Visão somente leitura da integração WhatsApp, sem segredos. */
export const whatsAppIntegrationSchema = z.object({
  state: z.enum(["blocked", "ready", "pairing", "connected"]),
  connectionStatus: z.string().nullable(),
  connectedPhone: z.string().nullable(),
  connectedProfileName: z.string().nullable(),
  providerConfigured: z.boolean(),
  /** Nome da instância com o final mascarado; nunca o token. */
  instanceNameMasked: z.string().nullable(),
  lastError: z.string().nullable(),
  isActive: z.boolean(),
});

export type WhatsAppIntegrationView = z.infer<typeof whatsAppIntegrationSchema>;

export const permissionModuleSchema = z.object({
  moduleKey: z.string(),
  enabled: z.boolean(),
});

export const permissionSettingsSchema = z.object({
  modules: z.array(permissionModuleSchema),
  policy: z.record(z.string(), z.unknown()),
});

export type PermissionSettingsView = z.infer<typeof permissionSettingsSchema>;