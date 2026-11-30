import {
  addDepartmentMember,
  createDepartment,
  deleteDepartment,
  departmentMemberSchema,
  departmentModuleSchema,
  departmentSchema,
  experienceSchema,
  getDepartment,
  listDepartments,
  removeDepartmentMember,
  setDepartmentLeader,
  setDepartmentModule,
  setExperience,
  updateDepartment,
  type AppDeps,
  listDepartmentPermissionGrants,
} from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { data, departmentViewSchema } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

const idParam = z.object({ id: z.string().min(1) });
const memberParam = z.object({ id: z.string().min(1), personId: z.string().min(1) });
const auth = (options: ApiOptions) => [requireIdentity(options), requireTenant];

const departmentGrantSchema = z
  .object({
    id: z.string(),
    departmentId: z.string(),
    granteeUserId: z.string(),
    granteeName: z.string(),
    granteeEmail: z.string(),
    moduleKey: z.string(),
    action: z.string(),
    grantedByUserId: z.string(),
    createdAt: z.string(),
  })
  .openapi("DepartmentPermissionGrant");

export function registerDepartmentRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({
      method: "get",
      path: "/departments",
      tags: ["Departments"],
      summary: "List ministries with the rehearsals toggle",
      security: dualSecurity,
      middleware: auth(options),
      responses: { 200: { description: "Ministries", content: jsonContent(data(z.array(departmentViewSchema))) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await listDepartments(deps, c.get("identity").actor) }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/departments",
      tags: ["Departments"],
      summary: "Create a ministry (admin only)",
      security: dualSecurity,
      middleware: auth(options),
      request: { body: { content: jsonContent(departmentSchema), required: true } },
      responses: { 201: { description: "Created", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await createDepartment(deps, c.get("identity").actor, departmentSchema.parse(await c.req.json())) }, 201),
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/departments/{id}",
      tags: ["Departments"],
      summary: "Ministry details; experience levels are hidden from regular volunteers",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Ministry", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await getDepartment(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/departments/{id}",
      tags: ["Departments"],
      summary: "Update a ministry (admin or leader)",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, body: { content: jsonContent(departmentSchema), required: true } },
      responses: { 200: { description: "Updated", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) =>
      c.json({
        data: await updateDepartment(deps, c.get("identity").actor, c.req.param("id"), departmentSchema.parse(await c.req.json())),
      }),
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/departments/{id}",
      tags: ["Departments"],
      summary: "Delete a ministry (admin only)",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam },
      responses: { 200: { description: "Deleted", content: jsonContent(data(z.object({ id: z.string() }))) }, ...errorResponses },
    }),
    async (c) => c.json({ data: await deleteDepartment(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({
      method: "post",
      path: "/departments/{id}/members",
      tags: ["Departments"],
      summary: "Add a member (admin or leader; leader flag admin-only)",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: idParam, body: { content: jsonContent(departmentMemberSchema), required: true } },
      responses: { 201: { description: "Added", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => {
      const body = departmentMemberSchema.parse(await c.req.json());
      return c.json({
        data: await addDepartmentMember(deps, c.get("identity").actor, c.req.param("id"), body.personId, body.isLeader),
      }, 201);
    },
  );

  app.openapi(
    createRoute({
      method: "delete",
      path: "/departments/{id}/members/{personId}",
      tags: ["Departments"],
      summary: "Remove a member",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: memberParam },
      responses: { 200: { description: "Removed", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => {
      const { id, personId } = c.req.param();
      return c.json({ data: await removeDepartmentMember(deps, c.get("identity").actor, id, personId) });
    },
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/departments/{id}/leader",
      tags: ["Departments"],
      summary: "Assign or remove a leader (admin only)",
      security: dualSecurity,
      middleware: auth(options),
      request: {
        params: idParam,
        body: { content: jsonContent(z.object({ personId: z.string().min(1), isLeader: z.boolean() })), required: true },
      },
      responses: { 200: { description: "Updated", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => {
      const body = z.object({ personId: z.string().min(1), isLeader: z.boolean() }).parse(await c.req.json());
      return c.json({
        data: await setDepartmentLeader(deps, c.get("identity").actor, c.req.param("id"), body.personId, body.isLeader),
      });
    },
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/departments/{id}/modules/{moduleKey}",
      tags: ["Departments"],
      summary: "Toggle a department module (rehearsals opt-in)",
      security: dualSecurity,
      middleware: auth(options),
      request: {
        params: z.object({ id: z.string(), moduleKey: z.string() }),
        body: { content: jsonContent(z.object({ enabled: z.boolean() })), required: true },
      },
      responses: { 200: { description: "Updated", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => {
      const { id, moduleKey } = c.req.param();
      const { enabled } = z.object({ enabled: z.boolean() }).parse(await c.req.json());
      return c.json({ data: await setDepartmentModule(deps, c.get("identity").actor, id, departmentModuleSchema.parse({ moduleKey, enabled })) });
    },
  );

  app.openapi(
    createRoute({
      method: "patch",
      path: "/departments/{id}/members/{personId}/experience",
      tags: ["Departments"],
      summary: "Set experience level (leaders/admins only)",
      security: dualSecurity,
      middleware: auth(options),
      request: {
        params: memberParam,
        body: { content: jsonContent(experienceSchema), required: true },
      },
      responses: { 200: { description: "Updated", content: jsonContent(data(z.unknown())) }, ...errorResponses },
    }),
    async (c) => {
      const { id, personId } = c.req.param();
      return c.json({
        data: await setExperience(deps, c.get("identity").actor, id, personId, experienceSchema.parse(await c.req.json())),
      });
    },
  );

  app.openapi(
    createRoute({
      method: "get",
      path: "/departments/{id}/permissions",
      tags: ["Departments"],
      summary: "Permission grants of a department (admin or its leader)",
      security: dualSecurity,
      middleware: auth(options),
      request: { params: z.object({ id: z.string().min(1) }) },
      responses: {
        200: {
          description: "Grants",
          content: jsonContent(data(z.array(departmentGrantSchema))),
        },
        ...errorResponses,
      },
    }),
    async (c) => {
      const grants = await listDepartmentPermissionGrants(
        deps,
        c.get("identity").actor,
        c.req.param("id"),
      );
      return c.json({
        data: grants.map((grant) => ({ ...grant, createdAt: grant.createdAt.toISOString() })),
      });
    },
  );
}
