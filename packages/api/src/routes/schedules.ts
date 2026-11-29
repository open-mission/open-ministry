import {
  assignPerson,
  getMonthlyGrid,
  listSchedule,
  removeAssignment,
  requestSubstitution,
  respondAssignment,
  answerSubstitution,
  type AppDeps,
} from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { data } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

const auth = (options: ApiOptions) => [requireIdentity(options), requireTenant];
const idParam = z.object({ id: z.string().min(1) });

export function registerScheduleRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/schedules",
      tags: ["Schedules"],
      summary: "Assignments for an event",
      security: dualSecurity,
      middleware: auth(options),
      request: { query: z.object({ eventId: z.string().min(1) }) },
      responses: { 200: { description: "Assignments", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({ data: await listSchedule(deps, c.get("identity").actor, c.req.query("eventId") as string) }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/schedules/month",
      tags: ["Schedules"],
      summary: "Monthly assignment grid",
      security: dualSecurity,
      middleware: auth(options),
      request: { query: z.object({ from: z.coerce.date(), to: z.coerce.date() }) },
      responses: { 200: { description: "Grid", content: jsonContent(data(z.array(z.unknown()))) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await getMonthlyGrid(deps, c.get("identity").actor, c.req.query()) }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/schedules/assignments",
      tags: ["Schedules"],
      summary: "Assign a volunteer to a department function",
      security: dualSecurity,
      middleware: auth(options),
      request: { body: { content: jsonContent(z.unknown()), required: true } },
      responses: { 201: { description: "Assigned", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({ data: await assignPerson(deps, c.get("identity").actor, await c.req.json()) }, 201),
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/schedules/assignments/{id}",
      tags: ["Schedules"],
      summary: "Remove an assignment",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Removed", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({ data: await removeAssignment(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/schedules/assignments/{id}/response",
      tags: ["Schedules"],
      summary: "One-touch confirm or decline",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, body: { content: jsonContent(z.unknown()), required: true } },
      responses: { 200: { description: "Recorded", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => {
      const body = await c.req.json();
      return c.json({
        data: await respondAssignment(deps, c.get("identity").actor, {
          ...body,
          assignmentId: c.req.param("id"),
        }),
      });
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/schedules/assignments/{id}/substitution",
      tags: ["Schedules"],
      summary: "Request a substitute",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, body: { content: jsonContent(z.unknown()), required: true } },
      responses: { 201: { description: "Requested", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => {
      const body = await c.req.json();
      return c.json({
        data: await requestSubstitution(deps, c.get("identity").actor, {
          ...body,
          assignmentId: c.req.param("id"),
        }),
      }, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/schedules/substitutions/{id}",
      tags: ["Schedules"],
      summary: "Answer a substitution request",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, body: { content: jsonContent(z.unknown()), required: true } },
      responses: { 200: { description: "Answered", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => {
      const body = await c.req.json();
      return c.json({
        data: await answerSubstitution(deps, c.get("identity").actor, {
          ...body,
          requestId: c.req.param("id"),
        }),
      });
    },
  );
}
