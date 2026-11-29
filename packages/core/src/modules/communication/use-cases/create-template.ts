import type { ActorContext } from "../../../shared/actor";
import { assertAnnouncementsModule, assertCanManageTemplates } from "../policy";
import { messageTemplateSchema } from "../schemas";
import type { CommunicationDeps } from "./types";

export async function createMessageTemplate(
  deps: CommunicationDeps,
  actor: ActorContext,
  input: unknown,
) {
  const organizationId = await assertAnnouncementsModule(deps, actor);
  assertCanManageTemplates(actor);
  const parsed = messageTemplateSchema.parse(input);
  return deps.communication.createTemplate(organizationId, {
    ...parsed,
    channels: { ...parsed.channels },
    createdByUserId: actor.userId,
  });
}
