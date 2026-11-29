import {
  createRehearsal,
  deleteRehearsal,
  listAttendance,
  listRehearsals,
  markAttendance,
  type AppDeps,
} from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { data } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

const auth = (options: ApiOptions) => [requireIdentity(options), requireTenant];
const idParam = z.object({ id: z.string().min(1) });

export function registerRehearsalRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/rehearsals",
      tags: ["Rehearsals"],
      summary: "Rehearsals for a department",
      security: dualSecurity,
      middleware: auth(options),
      request: { query: z.object({ departmentId: z.string().min(1) }) },
      responses: { 200: { description: "Rehearsals", content: jsonContent(data(z.array(z.unknown()))) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await listRehearsals(deps, c.get("identity").actor, c.req.query("departmentId") as string),
      }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/rehearsals",
      tags: ["Rehearsals"],
      summary: "Create a rehearsal (requires rehearsals module in church and department)",
      security: dualSecurity,
      middleware: auth(options),
      request: { body: { content: jsonContent(z.unknown()), required: true } },
      responses: { 201: { description: "Created", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({ data: await createRehearsal(deps, c.get("identity").actor, await c.req.json()) }, 201),
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/rehearsals/{id}",
      tags: ["Rehearsals"],
      summary: "Delete a rehearsal",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Deleted", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await deleteRehearsal(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/rehearsals/{id}/attendance",
      tags: ["Rehearsals"],
      summary: "Attendance list",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Attendance", content: jsonContent(data(z.array(z.unknown()))) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await listAttendance(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/rehearsals/{id}/attendance",
      tags: ["Rehearsals"],
      summary: "Record attendance (leaders/admins only)",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, body: { content: jsonContent(z.unknown()), required: true } },
      responses: { 201: { description: "Recorded", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => {
      const body = await c.req.json();
      return c.json({
        data: await markAttendance(deps, c.get("identity").actor, c.req.param("id"), body),
      }, 201);
    },
  );
}
