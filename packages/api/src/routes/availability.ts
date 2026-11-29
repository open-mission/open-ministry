import {
  aggregateQuerySchema,
  deleteUnavailability,
  getWeekly,
  listUnavailability,
  saveUnavailability,
  saveWeekly,
  saveWeeklySchema,
  unavailabilitySchema,
  getTeamAvailability,
  type AppDeps,
} from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import {
  aggregateEntrySchema,
  data,
  unavailabilitySchema as unavailabilityResponse,
} from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

const idParam = z.object({ id: z.string().min(1) });
const auth = (options: ApiOptions) => [requireIdentity(options), requireTenant];

export function registerAvailabilityRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/availability/weekly",
      tags: ["Availability"],
      summary: "Recurring weekly grid (own person or a managed member)",
      security: dualSecurity,
      middleware: auth(options),
      request: { query: z.object({ personId: z.string().optional() }) },
      responses: { 200: { description: "Weekly grid", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await getWeekly(deps, c.get("identity").actor, c.req.query("personId")) }),
  );

  app.openapi(
    createRoute({
      method: "put",
      path: "/availability/weekly",
      tags: ["Availability"],
      summary: "Save the weekly grid (single batched upsert)",
      security: dualSecurity,
      middleware: auth(options),
      request: {
        query: z.object({ personId: z.string().optional() }),
        body: { content: jsonContent(saveWeeklySchema), required: true },
      },
      responses: { 200: { description: "Saved", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await saveWeekly(deps, c.get("identity").actor, saveWeeklySchema.parse(await c.req.json()), c.req.query("personId")),
      }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/availability/unavailability",
      tags: ["Availability"],
      summary: "Date exceptions (reasons hidden from leaders)",
      security: dualSecurity,
      middleware: auth(options),
      request: { query: z.object({ personId: z.string().optional() }) },
      responses: { 200: { description: "Blocks", content: jsonContent(data(z.array(unavailabilityResponse))) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await listUnavailability(deps, c.get("identity").actor, c.req.query("personId")) }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/availability/unavailability",
      tags: ["Availability"],
      summary: "Create or update a date block",
      security: dualSecurity,
      middleware: auth(options),
      request: {
        query: z.object({ personId: z.string().optional() }),
        body: { content: jsonContent(unavailabilitySchema), required: true },
      },
      responses: { 201: { description: "Saved", content: jsonContent(data(unavailabilityResponse)) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await saveUnavailability(deps, c.get("identity").actor, unavailabilitySchema.parse(await c.req.json()), c.req.query("personId")),
      }, 201),
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/availability/unavailability/{id}",
      tags: ["Availability"],
      summary: "Delete a date block",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, query: z.object({ personId: z.string().optional() }) },
      responses: { 200: { description: "Deleted", content: jsonContent(data(z.object({ id: z.string() }))) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await deleteUnavailability(deps, c.get("identity").actor, c.req.param("id"), c.req.query("personId")),
      }),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/availability/team",
      tags: ["Availability"],
      summary: "Aggregated availability for scheduling; leaders never see private reasons",
      security: dualSecurity,
      middleware: auth(options),
      request: { query: aggregateQuerySchema },
      responses: { 200: { description: "Availability", content: jsonContent(data(z.array(aggregateEntrySchema))) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await getTeamAvailability(deps, c.get("identity").actor, aggregateQuerySchema.parse(c.req.query())) }),
  );
}
