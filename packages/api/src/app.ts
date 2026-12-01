import type { AppDeps } from "@openministry/core";
import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { handleApiError } from "./middleware/error";
import { requestIdMiddleware } from "./middleware/request-id";
import { corsMiddleware, securityHeadersMiddleware } from "./middleware/security";
import { dualSecurity, jsonContent, tags } from "./http/openapi";
import { registerIdentityRoutes } from "./routes/identity";
import { registerMeRoutes } from "./routes/me";
import { registerPeopleRoutes } from "./routes/people";
import { registerDepartmentRoutes } from "./routes/departments";
import { registerAvailabilityRoutes } from "./routes/availability";
import { registerEventRoutes } from "./routes/events";
import { registerScheduleRoutes } from "./routes/schedules";
import { registerPlanRoutes } from "./routes/plans";
import { registerRehearsalRoutes } from "./routes/rehearsals";
import { registerSongRoutes } from "./routes/songs";
import { registerCommunicationRoutes } from "./routes/communication";
import { registerTaskRoutes } from "./routes/tasks";
import { registerBibleRoutes } from "./routes/bible";
import { registerJobRoutes } from "./routes/jobs";
import { registerMediaRoutes } from "./routes/media";
import { registerOfflineRoutes } from "./routes/offline";
import { registerPermissionRoutes } from "./routes/permissions";
import { registerPlatformRoutes } from "./routes/platform";
import { registerSettingsRoutes } from "./routes/settings";
import { registerCalendarRoutes } from "./routes/calendar";
import { registerHomeRoutes } from "./routes/home";
import { data, healthSchema } from "./routes/schemas";
import type { ApiEnv, ApiOptions } from "./types";

export function createApiApp(deps: AppDeps, options: ApiOptions): OpenAPIHono<ApiEnv> {
  const root = new OpenAPIHono<ApiEnv>({
    defaultHook: (result) => {
      if (!result.success) throw result.error;
    },
  });
  // basePath must be set before registering routes so both routing and the spec are prefixed.
  const app = (options.basePath ? root.basePath(options.basePath) : root) as OpenAPIHono<ApiEnv>;

  app.use("*", requestIdMiddleware);
  app.use("*", corsMiddleware(options.allowedOrigins ?? []));
  app.use("*", securityHeadersMiddleware);
  app.onError(handleApiError);

  app.openAPIRegistry.registerComponent("securitySchemes", "SessionCookie", {
    type: "apiKey",
    in: "cookie",
    name: "better-auth.session_token",
  });
  app.openAPIRegistry.registerComponent("securitySchemes", "HttpBearer", {
    type: "http",
    scheme: "bearer",
    bearerFormat: "JWT",
  });
  app.openAPIRegistry.registerComponent("securitySchemes", "ApiKeyAuth", {
    type: "apiKey",
    in: "header",
    name: "x-api-key",
  });

  app.openapi(
    createRoute({
      method: "get",
      path: "/health",
      tags: ["System"],
      summary: "Liveness probe",
      security: [],
      responses: {
        200: { description: "Healthy", content: jsonContent(data(healthSchema.shape.data)) },
      },
    }),
    (c) =>
      c.json({
        data: { status: "ok" as const, service: options.title ?? "OpenMinistry API", version: options.version ?? "1.0.0" },
      }),
  );

  registerMeRoutes(app, deps, options);
  registerIdentityRoutes(app, deps, options);
  registerPermissionRoutes(app, deps, options);
  registerSettingsRoutes(app, deps, options);
  registerCalendarRoutes(app, deps, options);
  registerHomeRoutes(app, deps, options);
  registerPlatformRoutes(app, deps, options, options.hidePlatformRoutes === true);
  registerPeopleRoutes(app, deps, options);
  registerDepartmentRoutes(app, deps, options);
  registerAvailabilityRoutes(app, deps, options);
  registerEventRoutes(app, deps, options);
  registerScheduleRoutes(app, deps, options);
  registerPlanRoutes(app, deps, options);
  registerRehearsalRoutes(app, deps, options);
  registerSongRoutes(app, deps, options);
  registerCommunicationRoutes(app, deps, options);
  registerTaskRoutes(app, deps, options);
  registerBibleRoutes(app, deps, options);
  registerJobRoutes(app, deps, options);
  registerMediaRoutes(app, deps, options);
  registerOfflineRoutes(app, deps, options);

  app.doc31("/openapi.json", (c) => ({
    openapi: "3.1.0",
    info: {
      title: options.title ?? "OpenMinistry API",
      version: options.version ?? "1.0.0",
      description:
        "Portable REST API for OpenMinistry. Web uses the Better Auth session cookie; Mobile and MCP use Bearer tokens or API keys with explicit scopes.",
    },
    servers: [
      {
        url: options.basePath ? new URL(c.req.url).origin : `${new URL(c.req.url).origin}/api/v1`,
        description: "Current Next.js adapter",
      },
    ],
    security: dualSecurity,
    tags,
  }));

  return app;
}

export type { ApiEnv, ApiOptions, ActorResolverPort, ResolvedIdentity } from "./types";
export { z };
