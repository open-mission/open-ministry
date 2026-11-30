import { getCalendarBundle, calendarBundleSchema, calendarRangeSchema, type AppDeps } from "@openministry/core";
import { createRoute, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { data } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

export function registerCalendarRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/calendar",
      tags: ["Calendar"],
      summary: "Aggregated calendar (events, assignments, unavailability, birthdays)",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      request: { query: calendarRangeSchema },
      responses: {
        200: { description: "Calendar bundle", content: jsonContent(data(calendarBundleSchema)) },
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json({
        data: await getCalendarBundle(
          deps,
          c.get("identity").actor,
          calendarRangeSchema.parse(c.req.query()),
        ),
      }),
  );
}