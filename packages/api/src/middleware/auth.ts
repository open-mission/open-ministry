import { forbiddenError, tenantRequiredError, unauthenticatedError } from "@openministry/core";
import type { MiddlewareHandler } from "hono";
import type { ApiEnv, ApiOptions } from "../types";
import { assertRequestScope } from "./scope";
import type { PlatformStatement, PlatformActor } from "@openministry/core";

export function requireIdentity(options: ApiOptions): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    const identity = await options.resolver.resolve(c.req.raw);
    if (!identity) throw unauthenticatedError();
    assertRequestScope(identity, c.req.method, c.req.path);
    c.set("identity", identity);
    await next();
  };
}

export const requireTenant: MiddlewareHandler<ApiEnv> = async (c, next) => {
  if (!c.get("identity")?.actor.organizationId) throw tenantRequiredError();
  await next();
};

export function platformActor(c: { get: (key: "identity") => ApiEnv["Variables"]["identity"] }): PlatformActor {
  const identity = c.get("identity");
  return { ...identity.actor, platformRole: identity.platformRole, platformStatements: identity.platformStatements };
}

export function requirePlatformStatement(
  statement: PlatformStatement,
): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    const identity = c.get("identity");
    if (!identity) throw unauthenticatedError();
    if (!identity.platformStatements.includes(statement)) {
      throw forbiddenError(`Platform permission required: ${statement}.`);
    }
    await next();
  };
}
