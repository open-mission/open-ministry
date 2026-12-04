import {
  applyTemplate,
  createPlanItem,
  deletePlanItem,
  deleteTemplate,
  exportPlan,
  getAuthenticatedPlanPdf,
  getPlan,
  getPublicPlan,
  getPublicPlanPdf,
  importPlan,
  listTemplates,
  planItemSchema,
  reorderPlanItems,
  requestPlanPdf,
  saveAsTemplate,
  toggleShare,
  updatePlanItem,
  type AppDeps,
} from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { extractClientIp } from "../http/client-ip";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { enforceRateLimit } from "../middleware/rate-limit";
import { data } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

const safeDispositionFilename = (value: string) =>
  value.replace(/["\r\n\\]/g, "_").slice(0, 120) || "cronograma.pdf";

const auth = (options: ApiOptions) => [requireIdentity(options), requireTenant];
const idParam = z.object({ id: z.string().min(1) });

const planItemResponseSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  eventId: z.string(),
  sectionId: z.string().nullable(),
  type: z.enum(["header", "item"]),
  title: z.string(),
  description: z.string().nullable(),
  passage: z.string().nullable(),
  passageNote: z.string().nullable(),
  durationSeconds: z.number(),
  order: z.number(),
  personId: z.string().nullable(),
  customResponsible: z.string().nullable(),
  songId: z.string().nullable(),
});

const planItemUpdateSchema = planItemSchema.partial();

const planSchema = z.object({
  eventId: z.string(),
  startsAt: z.coerce.date(),
  items: z.array(
    planItemResponseSchema.extend({
      calculatedStartTime: z.coerce.date(),
      calculatedEndTime: z.coerce.date(),
      timeLabel: z.string(),
      durationLabel: z.string(),
    }),
  ),
});

export function registerPlanRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/plans/{eventId}",
      tags: ["Plans"],
      summary: "Event plan with calculated times",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: z.object({ eventId: z.string() }) },
      responses: { 200: { description: "Plan", content: jsonContent(data(planSchema)) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await getPlan(deps, c.get("identity").actor, c.req.param("eventId")) }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/plans/{eventId}/items",
      tags: ["Plans"],
      summary: "Add a section or item",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: z.object({ eventId: z.string() }), body: { content: jsonContent(planItemSchema), required: true } },
      responses: { 201: { description: "Created", content: jsonContent(data(planItemResponseSchema)) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await createPlanItem(deps, c.get("identity").actor, c.req.param("eventId"), await c.req.json()),
      }, 201),
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/plans/items/{id}",
      tags: ["Plans"],
      summary: "Update an item",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, body: { content: jsonContent(planItemUpdateSchema), required: true } },
      responses: { 200: { description: "Updated", content: jsonContent(data(planItemResponseSchema)) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await updatePlanItem(deps, c.get("identity").actor, c.req.param("id"), await c.req.json()),
      }),
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/plans/items/{id}",
      tags: ["Plans"],
      summary: "Delete an item",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Deleted", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await deletePlanItem(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "put",
      path: "/plans/{eventId}/order",
      tags: ["Plans"],
      summary: "Reorder plan items",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: z.object({ eventId: z.string() }), body: { content: jsonContent(z.unknown()), required: true } },
      responses: { 200: { description: "Reordered", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await reorderPlanItems(deps, c.get("identity").actor, c.req.param("eventId"), await c.req.json()),
      }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/plans/templates",
      tags: ["Plans"],
      summary: "List reusable templates",
      security: dualSecurity,
      middleware: auth(options),
      responses: { 200: { description: "Templates", content: jsonContent(data(z.array(z.unknown()))) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await listTemplates(deps, c.get("identity").actor) }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/plans/{eventId}/template",
      tags: ["Plans"],
      summary: "Save the plan as a template",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: z.object({ eventId: z.string() }), body: { content: jsonContent(z.unknown()), required: true } },
      responses: { 201: { description: "Saved", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await saveAsTemplate(deps, c.get("identity").actor, c.req.param("eventId"), await c.req.json()),
      }, 201),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/plans/{eventId}/template/{templateId}/apply",
      tags: ["Plans"],
      summary: "Apply a template",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: z.object({ eventId: z.string(), templateId: z.string() }) },
      responses: { 200: { description: "Applied", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => {
      const { eventId, templateId } = c.req.param();
      return c.json({ data: await applyTemplate(deps, c.get("identity").actor, eventId, templateId) });
    },
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/plans/templates/{id}",
      tags: ["Plans"],
      summary: "Delete a template",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Deleted", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await deleteTemplate(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/plans/{eventId}/export",
      tags: ["Plans"],
      summary: "Export plan as JSON",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: z.object({ eventId: z.string() }) },
      responses: { 200: { description: "Export", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await exportPlan(deps, c.get("identity").actor, c.req.param("eventId")) }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/plans/{eventId}/import",
      tags: ["Plans"],
      summary: "Import plan JSON",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: z.object({ eventId: z.string() }), body: { content: jsonContent(z.unknown()), required: true } },
      responses: { 200: { description: "Imported", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await importPlan(deps, c.get("identity").actor, c.req.param("eventId"), await c.req.json()),
      }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/plans/{eventId}/share",
      tags: ["Plans"],
      summary: "Generate, renew or revoke the public share token",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: z.object({ eventId: z.string() }), body: { content: jsonContent(z.unknown()), required: true } },
      responses: { 200: { description: "Share", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await toggleShare(deps, c.get("identity").actor, c.req.param("eventId"), await c.req.json()),
      }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/plans/{eventId}/pdf",
      tags: ["Plans"],
      summary: "Stream liturgical plan PDF for authenticated organization members",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: z.object({ eventId: z.string() }) },
      responses: {
        200: { description: "PDF stream" },
        ...errorResponses,
      },
    }),
    async (c) => {
      const actor = c.get("identity").actor;
      await enforceRateLimit(deps, actor, "plans:pdf", 20, 60);
      const doc = await getAuthenticatedPlanPdf(deps, actor, c.req.param("eventId"));
      return new Response(doc.stream as BodyInit, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${safeDispositionFilename(doc.filename)}"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/plans/{eventId}/pdf",
      tags: ["Plans"],
      summary: "Enqueue asynchronous PDF generation",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: z.object({ eventId: z.string() }) },
      responses: { 202: { description: "Queued", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({ data: await requestPlanPdf(deps, c.get("identity").actor, c.req.param("eventId")) }, 202),
  );

  // Public share — no session and no scopes; the adapter validates token, enabled flag and expiry.
  app.openapi(
    createRoute({
      method: "get",
      path: "/share/plans/{token}",
      tags: ["Plans"],
      summary: "Public liturgical plan by share token (safe fields only)",
      security: [],
      request: { params: z.object({ token: z.string().min(16) }) },
      responses: { 200: { description: "Public plan", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await getPublicPlan(deps, c.req.param("token"), extractClientIp(c.req.raw.headers)),
      }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/share/plans/{token}/pdf",
      tags: ["Plans"],
      summary: "Public liturgical plan PDF by share token",
      security: [],
      request: { params: z.object({ token: z.string().min(1) }) },
      responses: {
        200: { description: "PDF stream" },
        ...errorResponses,
      },
    }),
    async (c) => {
      const clientIp = extractClientIp(c.req.raw.headers);
      const doc = await getPublicPlanPdf(deps, c.req.param("token"), clientIp);
      return new Response(doc.stream as BodyInit, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${safeDispositionFilename(doc.filename)}"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "X-Robots-Tag": "noindex, nofollow",
        },
      });
    },
  );
}
