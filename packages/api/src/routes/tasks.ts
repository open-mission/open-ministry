import {
  createTask,
  deleteTask,
  getTask,
  listTaskAudit,
  listTasks,
  pinTask,
  reorderTasks,
  setTaskStatus,
  updateTask,
  type AppDeps,
} from "@openministry/core";
import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { dualSecurity, errorResponses, jsonContent } from "../http/openapi";
import { requireIdentity, requireTenant } from "../middleware/auth";
import { data } from "./schemas";
import type { ApiEnv, ApiOptions } from "../types";

const auth = (options: ApiOptions) => [requireIdentity(options), requireTenant];
const idParam = z.object({ id: z.string().min(1) });

export function registerTaskRoutes(
  app: OpenAPIHono<ApiEnv>,
  deps: AppDeps,
  options: ApiOptions,
): void {
  app.openapi(
    createRoute({ method: "get", path: "/tasks", tags: ["Tasks"], summary: "Task list (personal tasks stay private)", security: dualSecurity, middleware: auth(options), responses: { 200: { description: "Tasks", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => {
      const page = await listTasks(deps, c.get("identity").actor, c.req.query());
      return c.json({ data: page.items, meta: page.meta });
    },
  );

  app.openapi(
    createRoute({ method: "post", path: "/tasks", tags: ["Tasks"], summary: "Create a task", security: dualSecurity, middleware: auth(options), request: { body: { content: jsonContent(z.unknown()), required: true } }, responses: { 201: { description: "Created", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => c.json({ data: await createTask(deps, c.get("identity").actor, await c.req.json()) }, 201),
  );

  app.openapi(
    createRoute({ method: "put", path: "/tasks/order", tags: ["Tasks"], summary: "Reorder tasks", security: dualSecurity, middleware: auth(options), request: { body: { content: jsonContent(z.unknown()), required: true } }, responses: { 200: { description: "Reordered", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => c.json({ data: await reorderTasks(deps, c.get("identity").actor, await c.req.json()) }),
  );

  app.openapi(
    createRoute({ method: "get", path: "/tasks/{id}/audit", tags: ["Tasks"], summary: "Task history", security: dualSecurity, middleware: auth(options), request: { params: idParam }, responses: { 200: { description: "History", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => {
      const page = await listTaskAudit(deps, c.get("identity").actor, { ...c.req.query(), taskId: c.req.param("id") });
      return c.json({ data: page.items, meta: page.meta });
    },
  );

  app.openapi(
    createRoute({ method: "get", path: "/tasks/{id}", tags: ["Tasks"], summary: "Task details", security: dualSecurity, middleware: auth(options), request: { params: idParam }, responses: { 200: { description: "Task", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => c.json({ data: await getTask(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({ method: "patch", path: "/tasks/{id}", tags: ["Tasks"], summary: "Update a task", security: dualSecurity, middleware: auth(options), request: { params: idParam, body: { content: jsonContent(z.unknown()), required: true } }, responses: { 200: { description: "Updated", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => c.json({ data: await updateTask(deps, c.get("identity").actor, c.req.param("id"), await c.req.json()) }),
  );

  app.openapi(
    createRoute({ method: "delete", path: "/tasks/{id}", tags: ["Tasks"], summary: "Delete a task", security: dualSecurity, middleware: auth(options), request: { params: idParam }, responses: { 200: { description: "Deleted", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => c.json({ data: await deleteTask(deps, c.get("identity").actor, c.req.param("id")) }),
  );

  app.openapi(
    createRoute({ method: "post", path: "/tasks/{id}/status", tags: ["Tasks"], summary: "Change task status", security: dualSecurity, middleware: auth(options), request: { params: idParam, body: { content: jsonContent(z.unknown()), required: true } }, responses: { 200: { description: "Updated", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => c.json({ data: await setTaskStatus(deps, c.get("identity").actor, c.req.param("id"), await c.req.json()) }),
  );

  app.openapi(
    createRoute({ method: "post", path: "/tasks/{id}/pin", tags: ["Tasks"], summary: "Pin or unpin a task", security: dualSecurity, middleware: auth(options), request: { params: idParam, body: { content: jsonContent(z.unknown()), required: true } }, responses: { 200: { description: "Updated", content: jsonContent(data(z.unknown())) }, ...errorResponses } }),
    async (c) => c.json({ data: await pinTask(deps, c.get("identity").actor, c.req.param("id"), await c.req.json()) }),
  );
}
