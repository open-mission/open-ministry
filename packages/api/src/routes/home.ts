import { getHomeOverview, homeOverviewSchema, type AppDeps } from "@openministry/core";
import { createRoute, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { data } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

export function registerHomeRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/home/overview",
      tags: ["Home"],
      summary: "Next service team, set list keys and membership tenure",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      responses: {
        200: { description: "Home overview", content: jsonContent(data(homeOverviewSchema)) },
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await getHomeOverview(deps, c.get("identity").actor) }),
  );
}