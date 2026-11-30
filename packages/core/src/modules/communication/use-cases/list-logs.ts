import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { parsePagination } from "../../../shared/pagination";
import {
  assertAnnouncementsModule,
  assertCanReadLogs,
  assertCanReadWhatsappLogs,
} from "../policy";
import { listDeliveryLogsSchema, listWhatsappLogsSchema } from "../schemas";
import type { CommunicationDeps } from "./types";

export async function listDeliveryLogs(deps: CommunicationDeps, actor: ActorContext, input?: unknown) {
  const organizationId = await assertAnnouncementsModule(deps, actor);
  assertCanReadLogs(actor);
  const parsed = listDeliveryLogsSchema.parse(input ?? {});
  return deps.communication.listDeliveryLogs(organizationId, { ...parsed, ...parsePagination(parsed) });
}

export async function listWhatsappLogs(deps: CommunicationDeps, actor: ActorContext, input?: unknown) {
  const organizationId = requireOrganizationId(actor);
  const departmentIds = assertCanReadWhatsappLogs(actor);
  const parsed = listWhatsappLogsSchema.parse(input ?? {});
  return deps.whatsappLogs.list(organizationId, {
    ...parsed,
    departmentIds,
  });
}
