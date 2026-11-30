import { getOfflineData, type AppDeps } from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { data } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

const auth = (options: ApiOptions) => [requireIdentity(options), requireTenant];

export function registerOfflineRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/offline-data",
      tags: ["Identity"],
      summary: "Offline-first sync bundle for schedules, events and contacts",
      security: dualSecurity,
      middleware: auth(options),
      responses: {
        200: { description: "Offline bundle", content: jsonContent(data(z.unknown())) },
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await getOfflineData(deps, c.get("identity").actor) }),
  );
}
