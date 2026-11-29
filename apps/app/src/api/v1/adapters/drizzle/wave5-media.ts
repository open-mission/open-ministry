import "server-only";

import { and, desc, eq, notInArray } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  isSafeDownloadUrl,
  paginate,
  type MediaRecord,
  type StoragePort,
} from "@openministry/core";

/**
 * Wave 5 storage adapter.
 *
 * There is no dedicated media table in this schema. File metadata already
 * lives in `background_job.result` (`fileKey`, `fileUrl`/`downloadUrl`,
 * `fileName`, `fileSize`), so completed artifact jobs are the media source.
 * Only HTTPS UploadThing URLs are exposed (core `isSafeDownloadUrl`).
 */

const RESERVED_JOB_TYPES = ["announcement", "delivery_log", "message_template"] as const;

type JobRow = typeof schema.backgroundJob.$inferSelect;

function mediaScope(organizationId: string) {
  return and(
    eq(schema.backgroundJob.organizationId, organizationId),
    notInArray(schema.backgroundJob.type, [...RESERVED_JOB_TYPES]),
  );
}

function toMedia(row: JobRow): MediaRecord | null {
  const result = row.result;
  const url = result?.fileUrl ?? result?.downloadUrl;
  if (typeof url !== "string" || !isSafeDownloadUrl(url)) return null;
  const fileName = result?.fileName ?? "arquivo";
  return {
    id: row.id,
    organizationId: row.organizationId,
    fileKey: result?.fileKey ?? row.id,
    url,
    fileName,
    contentType: fileName.toLowerCase().endsWith(".pdf")
      ? "application/pdf"
      : "application/octet-stream",
    size: typeof result?.fileSize === "number" ? result.fileSize : 0,
    uploadedById: row.createdById,
    createdAt: row.createdAt,
  };
}

async function findRow(organizationId: string, mediaId: string): Promise<JobRow | null> {
  const rows = await db
    .select()
    .from(schema.backgroundJob)
    .where(and(mediaScope(organizationId), eq(schema.backgroundJob.id, mediaId)))
    .limit(1);
  return rows[0] ?? null;
}

export function createDrizzleStorageAdapter(): StoragePort {
  return {
    async list(organizationId, filter) {
      const rows = await db
        .select()
        .from(schema.backgroundJob)
        .where(mediaScope(organizationId))
        .orderBy(desc(schema.backgroundJob.createdAt));
      const records = rows
        .flatMap((row) => {
          const media = toMedia(row);
          return media ? [media] : [];
        })
        .filter((media) =>
          filter.uploadedById ? media.uploadedById === filter.uploadedById : true,
        );
      return paginate(records, filter);
    },

    async getMetadata(organizationId, mediaId) {
      const row = await findRow(organizationId, mediaId);
      return row ? toMedia(row) : null;
    },

    async remove(organizationId, mediaId) {
      const row = await findRow(organizationId, mediaId);
      if (!row?.result) return;
      // Discard the artifact metadata but keep the job's audit trail.
      const {
        fileKey: _fileKey,
        fileUrl: _fileUrl,
        downloadUrl: _downloadUrl,
        ...rest
      } = row.result;
      await db
        .update(schema.backgroundJob)
        .set({ result: rest })
        .where(and(mediaScope(organizationId), eq(schema.backgroundJob.id, mediaId)));
    },
  };
}

/** Alias for hosts wiring the port under a media-specific name. */
export const createDrizzleMediaStorage = createDrizzleStorageAdapter;
