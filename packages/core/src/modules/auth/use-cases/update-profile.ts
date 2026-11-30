import {
  requireNotImpersonating,
  requireScope,
  type ActorContext,
} from "../../../shared/actor";
import { conflictError, notFoundError } from "../../../shared/errors";
import type { ProfileRecord } from "../ports";
import { updateProfileSchema, type UpdateProfileInput } from "../schemas";
import type { AuthDeps } from "./types";

/** Atualiza o próprio perfil; nome de usuário não pode colidir com outro. */
export async function updateProfile(
  deps: AuthDeps,
  actor: ActorContext,
  input: UpdateProfileInput,
): Promise<ProfileRecord> {
  requireNotImpersonating(actor);
  requireScope(actor, "profile:write");
  const patch = updateProfileSchema.parse(input);

  if (patch.username) {
    const existing = await deps.auth.findUserByUsername(patch.username);
    if (existing && existing.id !== actor.userId) {
      throw conflictError("This username is already in use.");
    }
  }
  if (patch.username === "") patch.username = null;

  const updated = await deps.auth.updateProfile(actor.userId, {
    ...(patch.name !== undefined ? { name: patch.name } : {}),
    ...(patch.username !== undefined
      ? { username: patch.username, displayUsername: patch.username }
      : {}),
    ...(patch.birthday !== undefined ? { birthday: patch.birthday } : {}),
    ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
    ...(patch.image !== undefined ? { image: patch.image } : {}),
  });
  if (!updated) throw notFoundError("Profile");
  return updated;
}

export async function getProfile(deps: AuthDeps, actor: ActorContext): Promise<ProfileRecord | null> {
  return deps.auth.getProfile(actor.userId);
}
