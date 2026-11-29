import type { ActorContext } from "../../../shared/actor";
import { notFoundError } from "../../../shared/errors";
import { isSafeDownloadUrl } from "../../jobs/security";
import { assertCanAccessMedia, assertMediaOrganization } from "../policy";
import { mediaIdSchema } from "../schemas";
import type { MediaDeps } from "./types";

export async function getMediaMetadata(
  deps: MediaDeps,
  actor: ActorContext,
  mediaId: string,
) {
  const organizationId = assertMediaOrganization(actor);
  const id = mediaIdSchema.parse(mediaId);
  const media = await deps.storage.getMetadata(organizationId, id);
  if (!media) throw notFoundError("Media");
  assertCanAccessMedia(actor, media);
  return {
    ...media,
    url: isSafeDownloadUrl(media.url) ? media.url : null,
  };
}

export const getMetadata = getMediaMetadata;
