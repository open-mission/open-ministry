import type { ActorContext } from "../../../shared/actor";
import { assertCanManageOrganizationSettings } from "../policy";
import type { UpdateChurchSettingsInput } from "../schemas";
import type { OrganizationDeps } from "./types";

export async function updateChurchSettings(
  deps: OrganizationDeps,
  actor: ActorContext,
  input: UpdateChurchSettingsInput,
): Promise<{ id: string; name: string; slug: string }> {
  const organizationId = assertCanManageOrganizationSettings(actor);
  const updated = await deps.organizations.updateOrganization(organizationId, input);
  await deps.audit.record({
    action: "organization.settings_updated",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "organization",
    targetId: organizationId,
    summary: `Church settings updated for ${updated.name}.`,
    organizationId,
    metadata: { name: updated.name, slug: updated.slug },
  });
  return { id: updated.id, name: updated.name, slug: updated.slug };
}
