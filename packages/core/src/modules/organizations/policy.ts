import { isImpersonating, isOrganizationAdmin, requireOrganizationId, type ActorContext } from "../../shared/actor";
import { forbiddenError, impersonationActiveError } from "../../shared/errors";

export function assertCanManageOrganizationSettings(actor: ActorContext): string {
  const organizationId = requireOrganizationId(actor);
  if (isImpersonating(actor)) throw impersonationActiveError();
  if (!isOrganizationAdmin(actor)) {
    throw forbiddenError("Only church administrators can change organization settings.");
  }
  return organizationId;
}

export const defaultUserPreferences = (): {
  theme: "system" | "light" | "dark";
  locale: "pt-BR" | "en";
  emailNotifications: boolean;
  whatsappNotifications: boolean;
} => ({
  theme: "system",
  locale: "pt-BR",
  emailNotifications: true,
  whatsappNotifications: true,
});
