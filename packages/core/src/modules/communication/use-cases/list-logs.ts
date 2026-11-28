import type { ActorContext } from "../../../shared/actor";
import { parsePagination } from "../../../shared/pagination";
import { assertAnnouncementsModule, assertCanReadLogs } from "../policy";
import { listDeliveryLogsSchema } from "../schemas";
import type { CommunicationDeps } from "./types";

export async function listDeliveryLogs(deps: CommunicationDeps, actor: ActorContext, input?: unknown) {
  const organizationId = await assertAnnouncementsModule(deps, actor);
  assertCanReadLogs(actor);
  const parsed = listDeliveryLogsSchema.parse(input ?? {});
  return deps.communication.listDeliveryLogs(organizationId, { ...parsed, ...parsePagination(parsed) });
}
