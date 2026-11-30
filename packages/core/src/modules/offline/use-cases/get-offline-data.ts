import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import type { OfflineBundlePort } from "../ports";

export interface OfflineDeps {
  readonly offline: OfflineBundlePort;
}

export async function getOfflineData(deps: OfflineDeps, actor: ActorContext): Promise<unknown> {
  const organizationId = requireOrganizationId(actor);
  return deps.offline.getBundle(organizationId, actor.userId);
}
