import type { ActorContext } from "../../../shared/actor";
import { parsePagination } from "../../../shared/pagination";
import { assertAnnouncementsModule, assertCanReadTemplates } from "../policy";
import { listTemplatesSchema } from "../schemas";
import type { CommunicationDeps } from "./types";

export async function listMessageTemplates(deps: CommunicationDeps, actor: ActorContext, input?: unknown) {
  const organizationId = await assertAnnouncementsModule(deps, actor);
  assertCanReadTemplates(actor);
  const parsed = listTemplatesSchema.parse(input ?? {});
  return deps.communication.listTemplates(organizationId, { ...parsed, ...parsePagination(parsed) });
}
