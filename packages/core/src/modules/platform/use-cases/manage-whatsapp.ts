import type { PlatformActor } from "../policy";
import { assertPlatformAccess } from "../policy";
import type { WhatsappProviderInput } from "../schemas";
import type { PlatformDeps } from "./types";

export async function upsertWhatsappProvider(
  deps: PlatformDeps,
  actor: PlatformActor,
  input: WhatsappProviderInput,
) {
  assertPlatformAccess(actor, "manage-integrations");
  const provider = await deps.platform.upsertWhatsappProvider(input);
  await deps.audit.record({
    action: "integration.whatsapp_upserted",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "whatsapp_provider",
    targetId: provider.id,
    summary: `WhatsApp instance ${provider.instanceName} configured.`,
    organizationId: input.organizationId,
    metadata: { instanceName: provider.instanceName, managedByPlatform: provider.managedByPlatform },
  });
  return provider;
}

export async function listWhatsappProviders(
  deps: PlatformDeps,
  actor: PlatformActor,
  organizationId?: string,
) {
  assertPlatformAccess(actor, "manage-integrations");
  return deps.platform.listWhatsappProviders(organizationId);
}

export async function revokeWhatsappInstance(
  deps: PlatformDeps,
  actor: PlatformActor,
  instanceId: string,
) {
  assertPlatformAccess(actor, "manage-integrations");
  await deps.platform.revokeWhatsappInstance(instanceId);
  await deps.audit.record({
    action: "integration.instance_revoked",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "whatsapp_provider",
    targetId: instanceId,
    summary: "WhatsApp instance revoked.",
  });
  return { id: instanceId };
}
