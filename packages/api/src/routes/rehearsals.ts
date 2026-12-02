import {
  attendanceSchema,
  createRehearsal,
  deleteRehearsal,
  getRehearsal,
  getRehearsalAlerts,
  listAttendance,
  listRehearsals,
  markAttendance,
  resetRehearsalAlerts,
  saveRehearsalAlerts,
  updateRehearsal,
  type AppDeps,
} from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { data } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

const auth = (options: ApiOptions) => [requireIdentity(options), requireTenant];
const idParam = z.object({ id: z.string().min(1) });

/**
 * Contrato público da presença de ensaio. A tabela `rehearsal_attendance` já
 * isola por organização (RLS + filtros do repositório); aqui só tipamos o que
 * entra e sai da API v1.
 */
const attendanceRecordSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  eventId: z.string(),
  personId: z.string(),
  status: attendanceSchema.shape.status,
  markedByUserId: z.string().nullable(),
  markedAt: z.coerce.date(),
});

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
      summary: "Rehearsals for one department or all accessible departments",
      security: dualSecurity,
      middleware: auth(options),
      request: { query: z.object({ departmentId: z.string().min(1).optional() }) },
      responses: { 200: { description: "Rehearsals", content: jsonContent(data(z.array(z.unknown()))) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await listRehearsals(deps, c.get("identity").actor, c.req.query("departmentId")),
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
      method: "get",
      path: "/rehearsals/{id}",
      tags: ["Rehearsals"],
      summary: "Get rehearsal details",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Rehearsal", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await getRehearsal(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/rehearsals/{id}",
      tags: ["Rehearsals"],
      summary: "Update a rehearsal (leaders/admins only)",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, body: { content: jsonContent(z.unknown()), required: true } },
      responses: { 200: { description: "Updated", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await updateRehearsal(deps, c.get("identity").actor, c.req.param("id"), await c.req.json()),
      }),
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
      responses: { 200: { description: "Attendance", content: jsonContent(data(z.array(attendanceRecordSchema))) }, ...errorResponses },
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
      request: {
        params: idParam,
        body: { content: jsonContent(attendanceSchema), required: true },
      },
      responses: { 201: { description: "Recorded", content: jsonContent(data(attendanceRecordSchema)) }, ...errorResponses },
    }),
    async (c) => {
      const body = await c.req.json();
      return c.json({
        data: await markAttendance(deps, c.get("identity").actor, c.req.param("id"), body),
      }, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/departments/{id}/rehearsals/alerts",
      tags: ["Rehearsals"],
      summary: "Get or seed department rehearsal alert rules",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Rules", content: jsonContent(data(z.array(z.unknown()))) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await getRehearsalAlerts(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "put",
      path: "/departments/{id}/rehearsals/alerts",
      tags: ["Rehearsals"],
      summary: "Save department rehearsal alert rules (leaders/admins only)",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, body: { content: jsonContent(z.unknown()), required: true } },
      responses: { 200: { description: "Rules", content: jsonContent(data(z.array(z.unknown()))) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await saveRehearsalAlerts(deps, c.get("identity").actor, c.req.param("id"), await c.req.json()),
      }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/departments/{id}/rehearsals/alerts",
      tags: ["Rehearsals"],
      summary: "Reset department rehearsal alert rules to defaults (leaders/admins only)",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Rules", content: jsonContent(data(z.array(z.unknown()))) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await resetRehearsalAlerts(deps, c.get("identity").actor, c.req.param("id")) }),
  );
}
