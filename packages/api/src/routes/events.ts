import {
  createEvent,
  deleteEvent,
  eventSchema,
  getEvent,
  getPersonalCalendarFeed,
  listEvents,
  listEventsSchema,
  updateEvent,
  updateEventSchema,
  type AppDeps,
} from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { extractClientIp } from "../http/client-ip";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { data } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

const CALENDAR_NOT_FOUND_HEADERS = {
  "content-type": "text/plain; charset=utf-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow",
};

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const idParam = z.object({ id: z.string().min(1) });
const auth = (options: ApiOptions) => [requireIdentity(options), requireTenant];
const scopeQuery = z.object({ scope: z.enum(["single", "series"]).optional() });

export function registerEventRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/events",
      tags: ["Events"],
      summary: "List events in a date window",
      security: dualSecurity,
      middleware: auth(options),
      request: { query: listEventsSchema },
      responses: { 200: { description: "Events", content: jsonContent(data(z.array(z.unknown()))) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await listEvents(deps, c.get("identity").actor, c.req.query()) }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/calendar/events",
      tags: ["Events"],
      summary: "Calendar feed for the active church",
      security: dualSecurity,
      middleware: auth(options),
      request: { query: listEventsSchema },
      responses: { 200: { description: "Calendar", content: jsonContent(data(z.array(z.unknown()))) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await listEvents(deps, c.get("identity").actor, c.req.query()) }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/events",
      tags: ["Events"],
      summary: "Create an event or a recurring series",
      security: dualSecurity,
      middleware: auth(options),
      request: { body: { content: jsonContent(eventSchema), required: true } },
      responses: { 201: { description: "Created", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({ data: await createEvent(deps, c.get("identity").actor, await c.req.json()) }, 201),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/events/{id}",
      tags: ["Events"],
      summary: "Event details",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Event", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await getEvent(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/events/{id}",
      tags: ["Events"],
      summary: "Update one occurrence or the whole series",
      security: dualSecurity,
      middleware: auth(options),
      request: {
        params: idParam,
        query: scopeQuery,
        body: { content: jsonContent(updateEventSchema), required: true },
      },
      responses: { 200: { description: "Updated", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => {
      const body = updateEventSchema.parse(await c.req.json());
      const scope = c.req.query("scope") ?? "single";
      return c.json({
        data: await updateEvent(deps, c.get("identity").actor, c.req.param("id"), { ...body, scope }),
      });
    },
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/events/{id}",
      tags: ["Events"],
      summary: "Delete one occurrence or the whole series",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, query: scopeQuery },
      responses: { 200: { description: "Deleted", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await deleteEvent(
          deps,
          c.get("identity").actor,
          c.req.param("id"),
          c.req.query("scope") === "series" ? "series" : "single",
        ),
      }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/calendar/feed/{token}",
      tags: ["Events"],
      summary: "Public personal calendar ICS feed by private token",
      security: [],
      request: { params: z.object({ token: z.string().min(1) }) },
      responses: {
        200: { description: "ICS calendar feed" },
        304: { description: "Not modified" },
        404: { description: "Calendar not found" },
        429: { description: "Rate limited" },
      },
    }),
    async (c) => {
      const token = c.req.param("token");
      const clientIp = extractClientIp(c.req.raw.headers);
      const feed = await getPersonalCalendarFeed(deps, token, clientIp);
      if (!feed) {
        return new Response("Calendário não encontrado.", {
          status: 404,
          headers: CALENDAR_NOT_FOUND_HEADERS,
        });
      }

      const etag = `"${await sha256Hex(feed.ics)}"`;
      const safeFileName = feed.fileName.replace(/["\r\n\\]/g, "_").slice(0, 120) || "calendario.ics";
      const headers = {
        "content-type": "text/calendar; charset=utf-8",
        "content-disposition": `inline; filename="${safeFileName}"`,
        "cache-control": "private, max-age=300",
        etag,
        "x-content-type-options": "nosniff",
        "x-robots-tag": "noindex, nofollow",
      };

      const ifNoneMatch = c.req.header("if-none-match");
      if (ifNoneMatch) {
        const candidates = ifNoneMatch.split(",").map((value) => value.trim());
        if (candidates.includes(etag) || candidates.includes("*")) {
          return new Response(null, { status: 304, headers });
        }
      }

      return new Response(feed.ics, { status: 200, headers });
    },
  );
}
