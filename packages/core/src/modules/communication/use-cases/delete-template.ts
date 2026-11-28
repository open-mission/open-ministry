import type { ActorContext } from "../../../shared/actor";
import { assertAnnouncementsModule, assertCanManageTemplates } from "../policy";
import { templateIdSchema } from "../schemas";
import type { CommunicationDeps } from "./types";

export async function deleteMessageTemplate(
  deps: CommunicationDeps,
  actor: ActorContext,
  templateId: string,
) {
  const organizationId = await assertAnnouncementsModule(deps, actor);
  assertCanManageTemplates(actor);
  const id = templateIdSchema.parse(templateId);
  await deps.communication.deleteTemplate(organizationId, id);
  return { id };
}
