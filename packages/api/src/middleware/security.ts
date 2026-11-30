import { cors } from "hono/cors";
import type { MiddlewareHandler } from "hono";
import type { ApiEnv } from "../types";

/** Deny by default: only normalized, explicitly trusted origins are ever reflected. */
export function corsMiddleware(allowedOrigins: readonly string[] = []): MiddlewareHandler<ApiEnv> {
  if (allowedOrigins.includes("*")) {
    throw new Error("CORS wildcard is not allowed when credentials are enabled.");
  }
  const trusted = allowedOrigins.map((origin) => {
    try {
      return new URL(origin).origin;
    } catch {
      throw new Error(`Invalid trusted CORS origin: ${origin}`);
    }
  });

  return cors({
    origin: (origin) => (origin && trusted.includes(origin) ? origin : ""),
    allowMethods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "X-API-Key", "X-Request-Id"],
    exposeHeaders: ["X-Request-Id"],
    maxAge: 600,
    credentials: true,
  });
}

export const securityHeadersMiddleware: MiddlewareHandler<ApiEnv> = async (c, next) => {
  await next();
  c.header("Vary", "Origin");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "no-referrer");
  c.header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  if (!c.res.headers.has("Cache-Control")) {
    c.header("Cache-Control", "no-store");
  }
};
