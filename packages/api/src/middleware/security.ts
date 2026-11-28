import { cors } from "hono/cors";
import type { MiddlewareHandler } from "hono";
import type { ApiEnv } from "../types";

export function corsMiddleware(allowedOrigins: readonly string[] = ["*"]): MiddlewareHandler<ApiEnv> {
  return cors({
    origin: (origin) => (allowedOrigins.includes("*") || (origin && allowedOrigins.includes(origin)) ? origin ?? "*" : ""),
    allowMethods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "X-API-Key", "X-Request-Id"],
    exposeHeaders: ["X-Request-Id"],
    maxAge: 600,
    credentials: true,
  });
}

export const securityHeadersMiddleware: MiddlewareHandler<ApiEnv> = async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "no-referrer");
  c.header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  c.header("Cache-Control", "no-store");
};
