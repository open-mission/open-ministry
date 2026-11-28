import {
  API_SCOPES,
  MODULE_KEYS,
  PERMISSION_ACTIONS,
  scopesForChurchRole,
  type AppDeps,
} from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { data, permissionActionSchema } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

export function registerPermissionRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/permissions/catalog",
      tags: ["Permissions"],
      summary: "RBAC action catalog and API scopes for Web, Mobile and MCP",
      security: dualSecurity,
      middleware: [requireIdentity(options)],
      responses: {
        200: {
          description: "Catalog",
          content: jsonContent(data(z.object({
            modules: z.array(z.string()),
            actions: z.array(permissionActionSchema),
            scopes: z.array(z.string()),
          }))),
        },
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json({
        data: { modules: MODULE_KEYS, actions: PERMISSION_ACTIONS, scopes: API_SCOPES },
      }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/permissions/me",
      tags: ["Permissions"],
      summary: "Effective permission policy for the current actor",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      responses: {
        200: {
          description: "Effective permissions",
          content: jsonContent(data(z.object({
            role: z.string(),
            scopes: z.array(z.string()),
            modules: z.array(z.object({
              key: z.string(),
              enabled: z.boolean(),
              actions: z.record(z.string(), z.boolean()),
            })),
          }))),
        },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      const policy = await deps.permissions.getPolicy(actor.organizationId as string);
      const churchRole = actor.role;
      const role = churchRole === "owner" ? "admin" : churchRole;
      const modules = await Promise.all(
        MODULE_KEYS.map(async (key) => ({
          key,
          enabled: await deps.permissions.isModuleEnabled(actor.organizationId as string, key),
          actions: policy[role][key] as Record<string, boolean>,
        })),
      );
      return c.json({
        data: {
          role: churchRole,
          scopes: actor.authType === "session" ? scopesForChurchRole(churchRole) : actor.scopes,
          modules,
        },
      });
    },
  );
}
