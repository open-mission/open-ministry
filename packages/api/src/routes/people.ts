import {
  createPerson,
  deletePerson,
  getMoodOverview,
  getPerson,
  getPersonMood,
  listPeople,
  listPeopleSchema,
  moodSchema,
  personSchema,
  saveMood,
  setPersonLink,
  setPersonLinkSchema,
  updatePerson,
  updatePersonSchema,
  type AppDeps,
} from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import {
  data,
  moodSchema as moodResponse,
  personSchema as personResponse,
} from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

const idParam = z.object({ id: z.string().min(1) });
const auth = (options: ApiOptions) => [requireIdentity(options), requireTenant];

export function registerPeopleRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/people",
      tags: ["People"],
      summary: "Paginated people directory with search and filters",
      security: dualSecurity,
      middleware: auth(options),
      request: { query: listPeopleSchema },
      responses: { 200: { description: "People", content: jsonContent(data(z.array(personResponse))) }, ...errorResponses },
    }),
    async (c) => {
      const input = listPeopleSchema.parse(c.req.query());
      return c.json({ data: (await listPeople(deps, c.get("identity").actor, input)).items });
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/people",
      tags: ["People"],
      summary: "Register a person (admin only, may be a pre-registration without account)",
      security: dualSecurity,
      middleware: auth(options),
      request: { body: { content: jsonContent(personSchema), required: true } },
      responses: { 201: { description: "Created", content: jsonContent(data(personResponse)) }, ...errorResponses },
    }),
    async (c) => {
      const person = await createPerson(deps, c.get("identity").actor, personSchema.parse(await c.req.json()));
      return c.json({ data: person }, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/people/mood/overview",
      tags: ["People"],
      summary: "Felicitometro overview — leaders and admins only",
      security: dualSecurity,
      middleware: auth(options),
      responses: { 200: { description: "Overview", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await getMoodOverview(deps, c.get("identity").actor) }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/people/mood",
      tags: ["People"],
      summary: "Record your own daily mood",
      security: dualSecurity,
      middleware: auth(options),
      request: { body: { content: jsonContent(moodSchema), required: true } },
      responses: { 201: { description: "Saved", content: jsonContent(data(moodResponse)) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await saveMood(deps, c.get("identity").actor, moodSchema.parse(await c.req.json())) }, 201),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/people/{id}",
      tags: ["People"],
      summary: "Ministerial profile with departments and assignment history",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Profile", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await getPerson(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/people/{id}",
      tags: ["People"],
      summary: "Update a person (admin only)",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, body: { content: jsonContent(updatePersonSchema), required: true } },
      responses: { 200: { description: "Updated", content: jsonContent(data(personResponse)) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await updatePerson(deps, c.get("identity").actor, c.req.param("id"), updatePersonSchema.parse(await c.req.json())),
      }),
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/people/{id}",
      tags: ["People"],
      summary: "Delete a person (admin only; force unlink when linked)",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, query: z.object({ force: z.coerce.boolean().optional() }) },
      responses: { 200: { description: "Deleted", content: jsonContent(data(z.object({ id: z.string() }))) }, ...errorResponses },
    }),
    async (c) => {
      const force = z.coerce.boolean().parse(c.req.query("force") ?? "false");
      return c.json({ data: await deletePerson(deps, c.get("identity").actor, c.req.param("id"), force) });
    },
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/people/{id}/link",
      tags: ["People"],
      summary: "Link or unlink a person to an account (admin only)",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, body: { content: jsonContent(setPersonLinkSchema), required: true } },
      responses: { 200: { description: "Updated", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => {
      const body = setPersonLinkSchema.parse(await c.req.json());
      return c.json({
        data: await setPersonLink(deps, c.get("identity").actor, c.req.param("id"), body.userId, body.force),
      });
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/people/{id}/mood",
      tags: ["People"],
      summary: "Pastoral records — restricted to leaders, admins and the person itself",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Mood history", content: jsonContent(data(z.array(moodResponse))) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await getPersonMood(deps, c.get("identity").actor, c.req.param("id")) }),
  );
}
