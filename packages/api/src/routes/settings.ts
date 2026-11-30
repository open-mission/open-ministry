import {
  createCalendarFeed,
  createCalendarFeedSchema,
  deleteCalendarFeed,
  deletePasskey,
  deleteSession,
  getCalendarSettings,
  getNotificationPreferences,
  getPermissionSettings,
  getSettings,
  getWhatsAppIntegration,
  listPasskeys,
  listSessions,
  notificationPreferencePatchSchema,
  notificationPreferenceSchema,
  passkeySchema,
  permissionSettingsSchema,
  sessionSchema,
  setModuleEnabled,
  calendarFeedTokenSchema,
  calendarPreferenceSchema,
  updateCalendarFeedSchema,
  updateCalendarPreferences,
  updateCalendarFeed,
  calendarFeedSchema,
  updateChurchSettings,
  updateNotificationPreferences,
  updateUserPreferences,
  moduleToggleSchema,
  updateChurchSettingsSchema,
  userPreferencesSchema,
  whatsAppIntegrationSchema,
  type AppDeps,
} from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { data, settingsSchema } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

export function registerSettingsRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/settings",
      tags: ["Settings"],
      summary: "Unified church, profile, preferences and module settings",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      responses: {
        200: { description: "Settings", content: jsonContent(data(settingsSchema)) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      return c.json({ data: await getSettings(deps, actor) });
    },
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/settings/church",
      tags: ["Settings"],
      summary: "Update church profile (admin only)",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      request: { body: { content: jsonContent(updateChurchSettingsSchema), required: true } },
      responses: {
        200: { description: "Updated", content: jsonContent(data(z.object({ id: z.string(), name: z.string(), slug: z.string() }))) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      const input = updateChurchSettingsSchema.parse(await c.req.json());
      return c.json({ data: await updateChurchSettings(deps, actor, input) });
    },
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/settings/preferences",
      tags: ["Settings"],
      summary: "Update personal preferences",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      request: { body: { content: jsonContent(userPreferencesSchema), required: true } },
      responses: {
        200: { description: "Updated", content: jsonContent(data(userPreferencesSchema)) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      const input = userPreferencesSchema.parse(await c.req.json());
      return c.json({ data: await updateUserPreferences(deps, actor, input) });
    },
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/settings/modules/{moduleKey}",
      tags: ["Settings"],
      summary: "Enable or disable a church module (admin only)",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      request: {
        params: z.object({ moduleKey: z.string() }),
        body: { content: jsonContent(z.object({ enabled: z.boolean() })), required: true },
      },
      responses: {
        200: { description: "Updated", content: jsonContent(data(moduleToggleSchema)) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      const moduleKey = c.req.param("moduleKey");
      const { enabled } = z.object({ enabled: z.boolean() }).parse(await c.req.json());
      const parsed = moduleToggleSchema.parse({ moduleKey, enabled });
      return c.json({ data: await setModuleEnabled(deps, actor, parsed) });
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/settings/notifications",
      tags: ["Settings"],
      summary: "Personal notification preferences (email and WhatsApp)",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      responses: {
        200: { description: "Notification preferences", content: jsonContent(data(notificationPreferenceSchema)) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      return c.json({ data: await getNotificationPreferences(deps, actor) });
    },
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/settings/notifications",
      tags: ["Settings"],
      summary: "Update personal notification preferences",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      request: { body: { content: jsonContent(notificationPreferencePatchSchema), required: true } },
      responses: {
        200: { description: "Updated", content: jsonContent(data(notificationPreferenceSchema)) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      const input = notificationPreferencePatchSchema.parse(await c.req.json());
      return c.json({ data: await updateNotificationPreferences(deps, actor, input) });
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/settings/calendar",
      tags: ["Settings"],
      summary: "Calendar preferences and personal feed subscriptions",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      responses: {
        200: {
          description: "Calendar settings",
          content: jsonContent(
            data(z.object({ preferences: calendarPreferenceSchema, feeds: z.array(calendarFeedSchema) })),
          ),
        },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      return c.json({ data: await getCalendarSettings(deps, actor) });
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/settings/calendar",
      tags: ["Settings"],
      summary: "Create a personal calendar feed (token shown once)",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      request: { body: { content: jsonContent(createCalendarFeedSchema), required: false } },
      responses: {
        201: { description: "Feed created", content: jsonContent(data(calendarFeedTokenSchema)) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      const raw = await c.req.json().catch(() => ({}));
      const input = createCalendarFeedSchema.parse(raw ?? {});
      return c.json({ data: await createCalendarFeed(deps, actor, input) }, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/settings/calendar",
      tags: ["Settings"],
      summary: "Revoke a personal calendar feed",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      request: { query: z.object({ feedId: z.string().min(1) }) },
      responses: { 204: { description: "Revoked" }, ...errorResponses },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      const { feedId } = z.object({ feedId: z.string().min(1) }).parse(c.req.query());
      await deleteCalendarFeed(deps, actor, feedId);
      return c.body(null, 204);
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/settings/sessions",
      tags: ["Settings"],
      summary: "Active sessions of the current user",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      responses: {
        200: { description: "Sessions", content: jsonContent(data(z.array(sessionSchema))) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      return c.json({ data: await listSessions(deps, actor) });
    },
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/settings/sessions/{id}",
      tags: ["Settings"],
      summary: "Revoke one of the current user's sessions",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      request: { params: z.object({ id: z.string().min(1) }) },
      responses: { 204: { description: "Revoked" }, ...errorResponses },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      await deleteSession(deps, actor, c.req.param("id"));
      return c.body(null, 204);
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/settings/passkeys",
      tags: ["Settings"],
      summary: "Passkeys registered for the current user",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      responses: {
        200: { description: "Passkeys", content: jsonContent(data(z.array(passkeySchema))) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      return c.json({ data: await listPasskeys(deps, actor) });
    },
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/settings/passkeys",
      tags: ["Settings"],
      summary: "Remove one of the current user's passkeys",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      request: { query: z.object({ passkeyId: z.string().min(1) }) },
      responses: { 204: { description: "Removed" }, ...errorResponses },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      const { passkeyId } = z.object({ passkeyId: z.string().min(1) }).parse(c.req.query());
      await deletePasskey(deps, actor, passkeyId);
      return c.body(null, 204);
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/settings/whatsapp",
      tags: ["Settings"],
      summary: "Church WhatsApp integration (admin only, secrets masked)",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      responses: {
        200: { description: "WhatsApp integration", content: jsonContent(data(whatsAppIntegrationSchema)) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      return c.json({ data: await getWhatsAppIntegration(deps, actor) });
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/settings/permissions",
      tags: ["Settings"],
      summary: "Church module availability and role permission policy (admin only)",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      responses: {
        200: { description: "Permission settings", content: jsonContent(data(permissionSettingsSchema)) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      return c.json({ data: await getPermissionSettings(deps, actor) });
    },
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/settings/calendar",
      tags: ["Settings"],
      summary: "Update calendar display preferences (week start, timezone)",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      request: { body: { content: jsonContent(calendarPreferenceSchema), required: true } },
      responses: {
        200: { description: "Updated", content: jsonContent(data(calendarPreferenceSchema)) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      const input = calendarPreferenceSchema.parse(await c.req.json());
      return c.json({ data: await updateCalendarPreferences(deps, actor, input) });
    },
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/settings/calendar/{feedId}",
      tags: ["Settings"],
      summary: "Rename or rotate a calendar feed (new token returned once)",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      request: {
        params: z.object({ feedId: z.string().min(1) }),
        body: { content: jsonContent(updateCalendarFeedSchema), required: true },
      },
      responses: {
        200: { description: "Updated", content: jsonContent(data(calendarFeedTokenSchema)) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      const input = updateCalendarFeedSchema.parse(await c.req.json());
      return c.json({
        data: await updateCalendarFeed(deps, actor, c.req.param("feedId"), input),
      });
    },
  );
}
