import { notFoundError } from "../../../shared/errors";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { MODULE_KEYS, type ModuleKey } from "../../permissions/catalog";
import type { OrganizationDeps } from "./types";

export interface SettingsView {
  readonly organization: {
    readonly id: string;
    readonly name: string;
    readonly slug: string;
  };
  readonly user: {
    readonly id: string;
    readonly email: string;
    readonly preferences: Awaited<ReturnType<OrganizationDeps["organizations"]["getUserPreferences"]>>;
  };
  readonly modules: readonly { readonly key: ModuleKey; readonly enabled: boolean }[];
  readonly canManage: boolean;
}

export async function getSettings(deps: OrganizationDeps, actor: ActorContext): Promise<SettingsView> {
  const organizationId = requireOrganizationId(actor);
  const organization = await deps.organizations.getOrganization(organizationId);
  if (!organization) throw notFoundError("Organization");
  const preferences = await deps.organizations.getUserPreferences(actor.userId);
  const modules = await Promise.all(
    MODULE_KEYS.map(async (key) => ({
      key,
      enabled: await deps.permissions.isModuleEnabled(organizationId, key),
    })),
  );
  return {
    organization: { id: organization.id, name: organization.name, slug: organization.slug },
    user: { id: actor.userId, email: actor.email ?? "", preferences },
    modules,
    canManage: actor.role === "owner" || actor.role === "admin",
  };
}
