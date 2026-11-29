import type { ActorContext } from "../../../shared/actor";
import { parsePagination } from "../../../shared/pagination";
import { assertMediaOrganization, mediaVisibility } from "../policy";
import { listMediaSchema } from "../schemas";
import { isSafeDownloadUrl } from "../../jobs/security";
import type { MediaDeps } from "./types";

export async function listMedia(
  deps: MediaDeps,
  actor: ActorContext,
  input: unknown = {},
) {
  const organizationId = assertMediaOrganization(actor);
  const parsed = listMediaSchema.parse(input ?? {});
  const page = parsePagination({ page: parsed.page, limit: parsed.limit });
  const result = await deps.storage.list(organizationId, {
    ...page,
    ...mediaVisibility(actor),
  });
  return {
    ...result,
    items: result.items.map((item) => ({
      ...item,
      url: isSafeDownloadUrl(item.url) ? item.url : null,
    })),
  };
}
