import { createApiApp } from "@openministry/api";
import { handle } from "hono/vercel";

import { createV1Context } from "@/api/v1/deps";

/**
 * Thin Next.js adapter. The portable Hono router lives in @openministry/api;
 * identity and dependencies are resolved per request from Better Auth + Drizzle.
 */
const createHandler = () => async (request: Request) => {
  const { deps, identity } = await createV1Context(request);
  const app = createApiApp(deps, {
    resolver: {
      async resolve() {
        return identity;
      },
    },
  });
  return handle(app)(request);
};

export const GET = createHandler();
export const POST = createHandler();
export const PATCH = createHandler();
export const PUT = createHandler();
export const DELETE = createHandler();
export const OPTIONS = createHandler();
