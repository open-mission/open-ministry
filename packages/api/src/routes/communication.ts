import {
  createAnnouncement,
  createMessageTemplate,
  deleteMessageTemplate,
  getUnreadCount,
  listDeliveryLogs,
  listMessageTemplates,
  listNotifications,
  listWhatsappLogs,
  listWhatsappLogsSchema,
  markAllNotificationsRead,
  markNotificationRead,
  retryDelivery,
  type AppDeps,
} from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { enforceRateLimit } from "../middleware/rate-limit";
import { data } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

const auth = (options: ApiOptions) => [requireIdentity(options), requireTenant];
const idParam = z.object({ id: z.string().min(1) });

export function registerCommunicationRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({ method: "get", path: "/notifications", tags: ["Communication"], summary: "Inbox", security: dualSecurity, middleware: auth(options), responses: { 200: { description: "Inbox", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => {
      const page = await listNotifications(deps, c.get("identity").actor, c.req.query());
      return c.json({ data: page.items, meta: page.meta });
    },
  );

  app.openapi(
    createRoute({ method: "get", path: "/notifications/unread-count", tags: ["Communication"], summary: "Unread count", security: dualSecurity, middleware: auth(options), responses: { 200: { description: "Count", content: jsonContent(data(z.object({ count: z.number() }))) }, ...errorResponses } }),
    async (c) => c.json({ data: await getUnreadCount(deps, c.get("identity").actor) }),
  );

  app.openapi(
    createRoute({ method: "post", path: "/notifications/{id}/read", tags: ["Communication"], summary: "Mark one notification read", security: dualSecurity, middleware: auth(options), request: { params: idParam }, responses: { 200: { description: "Read", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => c.json({ data: await markNotificationRead(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({ method: "post", path: "/notifications/read-all", tags: ["Communication"], summary: "Mark all read", security: dualSecurity, middleware: auth(options), responses: { 200: { description: "Read", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => c.json({ data: await markAllNotificationsRead(deps, c.get("identity").actor) }),
  );

  app.openapi(
    createRoute({ method: "post", path: "/announcements", tags: ["Communication"], summary: "Send a multi-channel announcement", security: dualSecurity, middleware: auth(options), request: { body: { content: jsonContent(z.unknown()), required: true } }, responses: { 201: { description: "Sent", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => {
      const actor = c.get("identity").actor;
      await enforceRateLimit(deps, actor, "announcements:send", 10, 60);
      return c.json({ data: await createAnnouncement(deps, actor, await c.req.json()) }, 201);
    },
  );

  app.openapi(
    createRoute({ method: "get", path: "/communication/templates", tags: ["Communication"], summary: "Message templates", security: dualSecurity, middleware: auth(options), responses: { 200: { description: "Templates", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => {
      const page = await listMessageTemplates(deps, c.get("identity").actor, c.req.query());
      return c.json({ data: page.items, meta: page.meta });
    },
  );

  app.openapi(
    createRoute({ method: "post", path: "/communication/templates", tags: ["Communication"], summary: "Create template", security: dualSecurity, middleware: auth(options), request: { body: { content: jsonContent(z.unknown()), required: true } }, responses: { 201: { description: "Created", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => c.json({ data: await createMessageTemplate(deps, c.get("identity").actor, await c.req.json()) }, 201),
  );

  app.openapi(
    createRoute({ method: "delete", path: "/communication/templates/{id}", tags: ["Communication"], summary: "Delete template", security: dualSecurity, middleware: auth(options), request: { params: idParam }, responses: { 200: { description: "Deleted", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => c.json({ data: await deleteMessageTemplate(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({ method: "get", path: "/communication/logs/whatsapp", tags: ["Communication"], summary: "WhatsApp delivery logs", security: dualSecurity, middleware: auth(options), request: { query: z.object({ channel: z.literal("whatsapp").optional() }) }, responses: { 200: { description: "Logs", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => {
      const page = await listDeliveryLogs(deps, c.get("identity").actor, { ...c.req.query(), channel: "whatsapp" });
      return c.json({ data: page.items, meta: page.meta });
    },
  );

  app.openapi(
    createRoute({ method: "get", path: "/communication/logs/emails", tags: ["Communication"], summary: "Email delivery logs", security: dualSecurity, middleware: auth(options), request: { query: z.object({ channel: z.literal("email").optional() }) }, responses: { 200: { description: "Logs", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => {
      const page = await listDeliveryLogs(deps, c.get("identity").actor, { ...c.req.query(), channel: "email" });
      return c.json({ data: page.items, meta: page.meta });
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/communication/whatsapp/logs",
      tags: ["Communication"],
      summary: "Evolution WhatsApp message logs (admins or department leaders scoped to their departments)",
      security: dualSecurity,
      middleware: auth(options),
      request: { query: listWhatsappLogsSchema },
      responses: { 200: { description: "WhatsApp message logs", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await listWhatsappLogs(deps, c.get("identity").actor, c.req.query()) }),
  );

  app.openapi(
    createRoute({ method: "post", path: "/communication/whatsapp/{id}/retry", tags: ["Communication"], summary: "Retry WhatsApp delivery", security: dualSecurity, middleware: auth(options), request: { params: idParam }, responses: { 200: { description: "Retried", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => {
      const actor = c.get("identity").actor;
      await enforceRateLimit(deps, actor, "communication:retry", 5, 60);
      return c.json({ data: await retryDelivery(deps, actor, { deliveryId: c.req.param("id") }) });
    },
  );
}
