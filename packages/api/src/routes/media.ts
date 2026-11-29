import { getMediaMetadata, listMedia, removeMedia, type AppDeps } from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { data } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

const auth = (options: ApiOptions) => [requireIdentity(options), requireTenant];
const idParam = z.object({ id: z.string().min(1) });

export function registerMediaRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({ method: "get", path: "/media", tags: ["Media"], summary: "Media metadata (safe URLs only)", security: dualSecurity, middleware: auth(options), responses: { 200: { description: "Media", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => {
      const page = await listMedia(deps, c.get("identity").actor, c.req.query());
      return c.json({ data: page.items, meta: page.meta });
    },
  );

  app.openapi(
    createRoute({ method: "get", path: "/media/{id}", tags: ["Media"], summary: "Media metadata", security: dualSecurity, middleware: auth(options), request: { params: idParam }, responses: { 200: { description: "Metadata", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => c.json({ data: await getMediaMetadata(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({ method: "delete", path: "/media/{id}", tags: ["Media"], summary: "Remove media", security: dualSecurity, middleware: auth(options), request: { params: idParam }, responses: { 200: { description: "Removed", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => c.json({ data: await removeMedia(deps, c.get("identity").actor, c.req.param("id")) }),
  );
}
