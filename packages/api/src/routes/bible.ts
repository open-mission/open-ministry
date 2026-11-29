import { getVerseOfTheDay, type AppDeps } from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { data } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

export function registerBibleRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/bible/verse-of-the-day",
      tags: ["Bible"],
      summary: "Verse of the day (secrets never exposed)",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      request: { query: z.object({ reference: z.string().max(120).optional(), language: z.string().max(10).optional() }) },
      responses: { 200: { description: "Verse", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await getVerseOfTheDay(deps, c.get("identity").actor, c.req.query()) }),
  );
}
