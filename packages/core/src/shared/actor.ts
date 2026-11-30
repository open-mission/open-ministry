import { forbiddenError, scopeRequiredError, tenantRequiredError, unauthenticatedError } from "./errors";

export const ORGANIZATION_ROLES = ["owner", "admin", "member"] as const;
export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

export const AUTH_TYPES = ["session", "bearer", "api_key"] as const;
export type AuthType = (typeof AUTH_TYPES)[number];

/** One immutable request-scoped identity, shared by Web, Mobile and MCP callers. */
export interface ActorContext {
  readonly userId: string;
  readonly email: string | null;
  /** Must come from a verified Better Auth session before trusting `email` for invitations. */
  readonly emailVerified?: boolean;
  readonly organizationId: string | null;
  /** Ficha de pessoa vinculada ao usuário na igreja ativa, quando houver. */
  readonly personId?: string | null;
  readonly role: OrganizationRole;
  readonly departmentIds: readonly string[];
  readonly ledDepartmentIds: readonly string[];
  readonly scopes: readonly string[];
  readonly authType: AuthType;
  readonly impersonatorId?: string;
  /** Better Auth session id of the current request, when authenticated by cookie. */
  readonly sessionId?: string | null;
  readonly requestId: string;
}

export type ActorInput = Omit<ActorContext, "departmentIds" | "ledDepartmentIds" | "scopes"> & {
  departmentIds?: readonly string[];
  ledDepartmentIds?: readonly string[];
  scopes?: readonly string[];
};

export function createActorContext(input: ActorInput): ActorContext {
  if (!input.userId) throw unauthenticatedError("Actor requires a user id.");
  if (!AUTH_TYPES.includes(input.authType)) {
    throw unauthenticatedError("Unsupported authentication type.");
  }
  return {
    ...input,
    departmentIds: input.departmentIds ?? [],
    ledDepartmentIds: input.ledDepartmentIds ?? [],
    scopes: input.scopes ?? [],
  };
}

export const isOrganizationAdmin = (actor: ActorContext): boolean =>
  actor.role === "owner" || actor.role === "admin";

export const isDepartmentLeader = (actor: ActorContext, departmentId: string): boolean =>
  actor.ledDepartmentIds.includes(departmentId);

export const hasScope = (actor: ActorContext, scope: string): boolean =>
  actor.scopes.includes(scope);

export function requireScope(actor: ActorContext, scope: string): void {
  if (!hasScope(actor, scope)) throw scopeRequiredError(scope);
}

export function requireOrganizationId(actor: ActorContext): string {
  if (!actor.organizationId) throw tenantRequiredError();
  return actor.organizationId;
}

export function requireSameOrganization(actor: ActorContext, organizationId: string): void {
  const active = requireOrganizationId(actor);
  if (active !== organizationId) throw forbiddenError("Organization mismatch.");
}

export const isImpersonating = (actor: ActorContext): boolean => Boolean(actor.impersonatorId);

export function requireVerifiedEmail(actor: ActorContext): string {
  if (!actor.email || actor.emailVerified !== true) {
    throw unauthenticatedError("A verified email is required for this operation.");
  }
  if (isImpersonating(actor)) throw forbiddenError("Operation unavailable during impersonation.");
  return actor.email.toLowerCase();
}

export function requireNotImpersonating(actor: ActorContext): void {
  if (isImpersonating(actor)) throw forbiddenError("Operation unavailable during impersonation.");
}
