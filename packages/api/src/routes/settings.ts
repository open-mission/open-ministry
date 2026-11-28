import {
  getSettings,
  setModuleEnabled,
  updateChurchSettings,
  updateUserPreferences,
  moduleToggleSchema,
  updateChurchSettingsSchema,
  userPreferencesSchema,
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
}
