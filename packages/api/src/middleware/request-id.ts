import type { MiddlewareHandler } from "hono";
import type { ApiEnv } from "../types";

const SAFE_ID = /^[a-zA-Z0-9._-]{1,64}$/;

export const requestIdMiddleware: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const incoming = c.req.header("x-request-id");
  const requestId = incoming && SAFE_ID.test(incoming) ? incoming : crypto.randomUUID();
  c.set("requestId", requestId);
  c.header("X-Request-Id", requestId);
  await next();
};
