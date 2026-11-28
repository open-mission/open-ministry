import {
  impersonateMember,
  impersonateSchema,
  listPlatformAuditLogs,
  listPlans,
  listPlatformOrganizations,
  listWhatsappProviders,
  revokeWhatsappInstance,
  stopImpersonating,
  updateOrganizationPlan,
  updatePlanSchema,
  upsertWhatsappProvider,
  whatsappProviderSchema,
  type AppDeps,
} from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { serializeSessionCookie } from "../http/cookie";
import { platformActor, requireIdentity } from "../middleware/auth";
import { enforceRateLimit } from "../middleware/rate-limit";
import {
  auditPageSchema,
  data,
  platformOrganizationSchema,
  platformPlanSchema,
  whatsappProviderSchema as whatsappResponseSchema,
} from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

export function registerPlatformRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
  hidden = false,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/platform/organizations",
      tags: ["Platform"],
      summary: "List all organizations (manage-organizations)",
      hide: hidden,
      security: dualSecurity,
      middleware: [requireIdentity(options)],
      responses: {
        200: { description: "Organizations", content: jsonContent(data(z.array(platformOrganizationSchema))) },
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await listPlatformOrganizations(deps, platformActor(c)) }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/platform/plans",
      tags: ["Platform"],
      summary: "List platform plans (manage-plans)",
      hide: hidden,
      security: dualSecurity,
      middleware: [requireIdentity(options)],
      responses: {
        200: { description: "Plans", content: jsonContent(data(z.array(platformPlanSchema))) },
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await listPlans(deps, platformActor(c)) }),
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/platform/organizations/{id}/plan",
      tags: ["Platform"],
      summary: "Assign a plan to an organization",
      hide: hidden,
      security: dualSecurity,
      middleware: [requireIdentity(options)],
      request: {
        params: z.object({ id: z.string() }),
        body: { content: jsonContent(updatePlanSchema.omit({ organizationId: true })), required: true },
      },
      responses: {
        200: { description: "Updated", content: jsonContent(data(platformOrganizationSchema)) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const id = c.req.param("id");
      const body = updatePlanSchema.omit({ organizationId: true }).parse(await c.req.json());
      return c.json({
        data: await updateOrganizationPlan(deps, platformActor(c), {
          organizationId: id,
          planId: body.planId,
          featureOverrides: body.featureOverrides,
          notes: body.notes,
        }),
      });
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/platform/whatsapp",
      tags: ["Platform"],
      summary: "List WhatsApp providers with masked secrets",
      hide: hidden,
      security: dualSecurity,
      middleware: [requireIdentity(options)],
      responses: {
        200: { description: "Providers", content: jsonContent(data(z.array(whatsappResponseSchema))) },
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await listWhatsappProviders(deps, platformActor(c)) }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/platform/whatsapp",
      tags: ["Platform"],
      summary: "Configure a WhatsApp provider",
      hide: hidden,
      security: dualSecurity,
      middleware: [requireIdentity(options)],
      request: { body: { content: jsonContent(whatsappProviderSchema), required: true } },
      responses: {
        201: { description: "Configured", content: jsonContent(data(whatsappResponseSchema)) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const input = whatsappProviderSchema.parse(await c.req.json());
      const provider = await upsertWhatsappProvider(deps, platformActor(c), input);
      return c.json({ data: provider }, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/platform/whatsapp/{id}",
      tags: ["Platform"],
      summary: "Revoke a WhatsApp instance",
      hide: hidden,
      security: dualSecurity,
      middleware: [requireIdentity(options)],
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: { description: "Revoked", content: jsonContent(data(z.object({ id: z.string() }))) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const id = c.req.param("id");
      return c.json({ data: await revokeWhatsappInstance(deps, platformActor(c), id) });
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/platform/audit",
      tags: ["Platform"],
      summary: "Read platform audit log (read-audit)",
      hide: hidden,
      security: dualSecurity,
      middleware: [requireIdentity(options)],
      request: { query: z.object({ action: z.string().optional(), limit: z.coerce.number().optional() }) },
      responses: {
        200: { description: "Audit log", content: jsonContent(auditPageSchema) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const query = z.object({ action: z.string().optional(), limit: z.coerce.number().optional() }).parse(c.req.query());
      const page = await listPlatformAuditLogs(deps, platformActor(c), {
        action: query.action,
        limit: query.limit,
      });
      return c.json({ data: page.items, meta: page.meta });
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/platform/impersonation",
      tags: ["Platform"],
      summary: "Start an audited impersonation session",
      hide: hidden,
      security: dualSecurity,
      middleware: [requireIdentity(options)],
      request: { body: { content: jsonContent(impersonateSchema), required: true } },
      responses: {
        201: {
          description: "Impersonation started",
          content: jsonContent(data(z.object({
            targetUserId: z.string(),
            expiresAt: z.iso.datetime(),
            activeOrganizationId: z.string().nullable(),
          }))),
        },
        ...errorResponses,
      },
    }),
    async (c) => {
      const actor = c.get("identity").actor;
      await enforceRateLimit(deps, actor, "impersonation:start", 5, 60);
      const { targetUserId } = impersonateSchema.parse(await c.req.json());
      const { sessionCookie, ...result } = await impersonateMember(deps, platformActor(c), targetUserId);
      const headers = sessionCookie ? { "Set-Cookie": serializeSessionCookie(sessionCookie) } : undefined;
      return c.json({ data: result }, 201, headers ?? {});
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/platform/impersonation/stop",
      tags: ["Platform"],
      summary: "Stop the active impersonation session",
      hide: hidden,
      security: dualSecurity,
      middleware: [requireIdentity(options)],
      responses: {
        200: { description: "Stopped", content: jsonContent(data(z.object({ stopped: z.literal(true) }))) },
        ...errorResponses,
      },
    }),
    async (c) => {
      const actor = c.get("identity").actor;
      return c.json({ data: await stopImpersonating(deps, actor) });
    },
  );
}
