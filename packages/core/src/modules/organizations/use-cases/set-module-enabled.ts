import type { ActorContext } from "../../../shared/actor";
import { assertCanManageOrganizationSettings } from "../policy";
import type { ModuleToggleInput } from "../schemas";
import type { OrganizationDeps } from "./types";

export async function setModuleEnabled(
  deps: OrganizationDeps,
  actor: ActorContext,
  input: ModuleToggleInput,
): Promise<ModuleToggleInput> {
  const organizationId = assertCanManageOrganizationSettings(actor);
  await deps.permissions.setModuleEnabled(organizationId, input.moduleKey, input.enabled);
  await deps.audit.record({
    action: "organization.module_toggled",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "organization_module",
    targetId: `${organizationId}:${input.moduleKey}`,
    summary: `Module ${input.moduleKey} ${input.enabled ? "enabled" : "disabled"}.`,
    organizationId,
    metadata: { moduleKey: input.moduleKey, enabled: input.enabled },
  });
  return input;
}
