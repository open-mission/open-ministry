import { createApiApp } from "@openministry/api";
import { handle } from "hono/vercel";

import { createV1Context } from "@/api/v1/deps";
import { getTrustedOrigins } from "@/lib/auth";

/**
 * Thin Next.js adapter. The portable Hono router lives in @openministry/api.
 * Security defaults come from the same trusted-origin list Better Auth uses.
 */
const createHandler = () => async (request: Request) => {
  const { deps, identity } = await createV1Context(request);
  const app = createApiApp(deps, {
    resolver: {
      async resolve() {
        return identity;
      },
    },
    allowedOrigins: getTrustedOrigins(),
    basePath: "/api/v1",
    hidePlatformRoutes:
      process.env.NODE_ENV === "production" && identity?.platformRole !== "super_admin",
  });
  return handle(app)(request);
};

export const GET = createHandler();
export const POST = createHandler();
export const PATCH = createHandler();
export const PUT = createHandler();
export const DELETE = createHandler();
export const OPTIONS = createHandler();
