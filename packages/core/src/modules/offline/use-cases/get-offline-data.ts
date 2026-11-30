import {
  requireOrganizationId,
  requireScope,
  type ActorContext,
} from "../../../shared/actor";
import type { OfflineBundlePort } from "../ports";

export interface OfflineDeps {
  readonly offline: OfflineBundlePort;
}

const OFFLINE_REQUIRED_SCOPES = [
  "events:read",
  "schedules:read",
  "plans:read",
  "people:read",
] as const;

export async function getOfflineData(deps: OfflineDeps, actor: ActorContext): Promise<unknown> {
  const organizationId = requireOrganizationId(actor);
  if (actor.authType !== "session" && !actor.scopes.includes("*")) {
    for (const scope of OFFLINE_REQUIRED_SCOPES) {
      requireScope(actor, scope);
    }
  }
  return deps.offline.getBundle(organizationId, actor.userId);
}
