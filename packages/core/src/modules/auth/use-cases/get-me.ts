import { unauthenticatedError } from "../../../shared/errors";
import { isImpersonating, type ActorContext } from "../../../shared/actor";
import { scopesForChurchRole } from "../../permissions/platform-policy";
import type { AuthDeps } from "./types";

export interface MeView {
  readonly user: {
    readonly id: string;
    readonly name: string;
    readonly email: string;
    readonly tourCompleted: boolean;
    readonly phone: string | null;
    readonly birthday: string | null;
    readonly username: string | null;
    readonly image: string | null;
  };
  readonly context: {
    readonly organizationId: string | null;
    readonly organizationName: string | null;
    readonly role: "owner" | "admin" | "member";
    readonly scopes: readonly string[];
  };
  readonly organizations: readonly {
    readonly organizationId: string;
    readonly organizationName: string;
    readonly role: "owner" | "admin" | "member";
  }[];
  readonly authType: ActorContext["authType"];
  readonly isImpersonating: boolean;
}

export async function getMe(deps: AuthDeps, actor: ActorContext): Promise<MeView> {
  const user = await deps.auth.getUser(actor.userId);
  if (!user) throw unauthenticatedError("Session user no longer exists.");
  const memberships = await deps.auth.listMemberships(actor.userId);
  const activeId = actor.organizationId ?? (await deps.auth.getActiveOrganizationId(actor.userId));
  const active = memberships.find((item) => item.organizationId === activeId) ?? null;
  const role = active?.role ?? "member";
  const scopes =
    actor.authType === "session" ? scopesForChurchRole(role) : actor.scopes;

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      tourCompleted: user.tourCompleted,
      phone: user.phone,
      birthday: user.birthday,
      username: user.username ?? null,
      image: user.image ?? null,
    },
    context: {
      organizationId: active?.organizationId ?? null,
      organizationName: active?.organizationName ?? null,
      role,
      scopes,
    },
    organizations: memberships.map((item) => ({
      organizationId: item.organizationId,
      organizationName: item.organizationName,
      role: item.role,
    })),
    authType: actor.authType,
    isImpersonating: isImpersonating(actor),
  };
}
