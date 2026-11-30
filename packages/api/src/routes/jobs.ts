import { getJob, listJobs, removeJob, retryJob, type AppDeps } from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { data } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

const auth = (options: ApiOptions) => [requireIdentity(options), requireTenant];
const idParam = z.object({ id: z.string().min(1) });

export function registerJobRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({ method: "get", path: "/jobs", tags: ["Jobs"], summary: "Background jobs", security: dualSecurity, middleware: auth(options), responses: { 200: { description: "Jobs", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => {
      const page = await listJobs(deps, c.get("identity").actor, c.req.query());
      return c.json({ data: page.items, meta: page.meta });
    },
  );

  app.openapi(
    createRoute({ method: "get", path: "/jobs/{id}", tags: ["Jobs"], summary: "Job progress and safe download URL", security: dualSecurity, middleware: auth(options), request: { params: idParam }, responses: { 200: { description: "Job", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => c.json({ data: await getJob(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({ method: "delete", path: "/jobs/{id}", tags: ["Jobs"], summary: "Delete a job", security: dualSecurity, middleware: auth(options), request: { params: idParam }, responses: { 200: { description: "Deleted", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => c.json({ data: await removeJob(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/jobs/{id}/retry",
      tags: ["Jobs"],
      summary: "Requeue a failed job",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: {
        200: { description: "Job requeued", content: jsonContent(data(z.unknown())) },
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json({
        data: await retryJob(deps, c.get("identity").actor, c.req.param("id")),
      }),
  );
}
