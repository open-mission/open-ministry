import { getMe, switchOrganization, type AppDeps } from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { data } from "./schemas";
import { meSchema, churchRoleSchema } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

export function registerMeRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/me",
      tags: ["Identity"],
      summary: "Current actor, active organization and effective scopes",
      security: dualSecurity,
      middleware: [requireIdentity(options)],
      responses: {
        200: { description: "Current identity", content: jsonContent(data(meSchema)) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      return c.json({ data: await getMe(deps, actor) });
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/me/context",
      tags: ["Identity"],
      summary: "Switch the active organization",
      security: dualSecurity,
      middleware: [requireIdentity(options), requireTenant],
      request: {
        body: {
          content: jsonContent(z.object({ organizationId: z.string().min(1) })),
          required: true,
        },
      },
      responses: {
        200: {
          description: "Active organization switched",
          content: jsonContent(data(z.object({ organizationId: z.string(), role: churchRoleSchema }))),
        },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { actor } = c.get("identity");
      const { organizationId } = z.object({ organizationId: z.string().min(1) }).parse(await c.req.json());
      const result = await switchOrganization(deps, actor, organizationId);
      const memberships = await deps.auth.listMemberships(actor.userId);
      const role = memberships.find((item) => item.organizationId === organizationId)?.role ?? "member";
      return c.json({ data: { organizationId: result.organizationId, role } });
    },
  );
}
