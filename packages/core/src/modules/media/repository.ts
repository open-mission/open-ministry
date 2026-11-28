import type { ClockPort } from "../../shared/clock";
import { paginate, type Page } from "../../shared/pagination";
import type { MediaListFilter, MediaRecord, StoragePort } from "./ports";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export type MediaSeed = Pick<MediaRecord, "organizationId" | "url"> &
  Partial<MediaRecord>;

export function createInMemoryMediaRepository(
  clock: ClockPort,
  seed: { media?: readonly MediaSeed[] } = {},
): StoragePort {
  const files: Mutable<MediaRecord>[] = (seed.media ?? []).map((item, index) => ({
    id: item.id ?? `media-${index + 1}`,
    organizationId: item.organizationId,
    fileKey: item.fileKey ?? item.id ?? `file-${index + 1}`,
    url: item.url,
    fileName: item.fileName ?? "arquivo",
    contentType: item.contentType ?? "application/octet-stream",
    size: item.size ?? 0,
    uploadedById: item.uploadedById ?? null,
    createdAt: item.createdAt ?? clock.now(),
  }));

  const scoped = (organizationId: string, mediaId: string): Mutable<MediaRecord> | undefined =>
    files.find((item) => item.organizationId === organizationId && item.id === mediaId);

  const copy = (file: Mutable<MediaRecord>): MediaRecord => ({ ...file });

  return {
    async list(organizationId: string, filter: MediaListFilter): Promise<Page<MediaRecord>> {
      let rows = files.filter((item) => item.organizationId === organizationId);
      if (filter.uploadedById) {
        rows = rows.filter((item) => item.uploadedById === filter.uploadedById);
      }
      rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return paginate(rows.map(copy), { page: filter.page, limit: filter.limit });
    },
    async getMetadata(organizationId, mediaId) {
      const file = scoped(organizationId, mediaId);
      return file ? copy(file) : null;
    },
    async remove(organizationId, mediaId) {
      const index = files.findIndex(
        (item) => item.organizationId === organizationId && item.id === mediaId,
      );
      if (index >= 0) files.splice(index, 1);
    },
  };
}
