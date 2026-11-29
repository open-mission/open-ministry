import type { ActorContext } from "../../../shared/actor";
import { notFoundError } from "../../../shared/errors";
import { assertCanAccessMedia, assertMediaOrganization } from "../policy";
import { mediaIdSchema } from "../schemas";
import type { MediaDeps } from "./types";

export async function removeMedia(
  deps: MediaDeps,
  actor: ActorContext,
  mediaId: string,
) {
  const organizationId = assertMediaOrganization(actor);
  const id = mediaIdSchema.parse(mediaId);
  const media = await deps.storage.getMetadata(organizationId, id);
  if (!media) throw notFoundError("Media");
  assertCanAccessMedia(actor, media);
  await deps.storage.remove(organizationId, id);
  return { id };
}
