import "server-only";

import { and, desc, eq, notInArray } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  isSafeDownloadUrl,
  notFoundError,
  paginate,
  type JobRecord,
  type JobRepositoryPort,
} from "@openministry/core";

/** Wave 5 jobs adapter over the existing `background_job` table. */

/** Reserved types store communication/delivery metadata, not user jobs. */
const RESERVED_JOB_TYPES = ["announcement", "delivery_log", "message_template"] as const;

type JobRow = typeof schema.backgroundJob.$inferSelect;

function jobScope(organizationId: string) {
  return and(
    eq(schema.backgroundJob.organizationId, organizationId),
    notInArray(schema.backgroundJob.type, [...RESERVED_JOB_TYPES]),
  );
}

/** Never hand an attacker-controlled URL back to a downloader/redirect. */
function safeArtifactUrl(result: JobRow["result"]): string | null {
  const candidate = result?.fileUrl ?? result?.downloadUrl;
  return typeof candidate === "string" && isSafeDownloadUrl(candidate) ? candidate : null;
}

function toJob(row: JobRow): JobRecord {
  return {
    id: row.id,
    organizationId: row.organizationId,
    type: row.type,
    status: row.status as JobRecord["status"],
    progress: row.progress,
    fileUrl: safeArtifactUrl(row.result),
    createdById: row.createdById,
    createdAt: row.createdAt,
    error: row.error,
  };
}

async function findRow(organizationId: string, jobId: string): Promise<JobRow | null> {
  const rows = await db
    .select()
    .from(schema.backgroundJob)
    .where(and(jobScope(organizationId), eq(schema.backgroundJob.id, jobId)))
    .limit(1);
  return rows[0] ?? null;
}

export function createDrizzleJobRepository(): JobRepositoryPort {
  return {
    async list(organizationId, filter) {
      const conditions = [jobScope(organizationId)];
      if (filter.status) conditions.push(eq(schema.backgroundJob.status, filter.status));
      if (filter.createdById) {
        conditions.push(eq(schema.backgroundJob.createdById, filter.createdById));
      }
      const rows = await db
        .select()
        .from(schema.backgroundJob)
        .where(and(...conditions))
        .orderBy(desc(schema.backgroundJob.createdAt));
      return paginate(rows.map(toJob), filter);
    },

    async get(organizationId, jobId) {
      const row = await findRow(organizationId, jobId);
      return row ? toJob(row) : null;
    },

    async remove(organizationId, jobId) {
      const row = await findRow(organizationId, jobId);
      if (!row) throw notFoundError("Job");
      if (!row.result) return;
      const {
        fileKey: _fileKey,
        fileUrl: _fileUrl,
        downloadUrl: _downloadUrl,
        ...rest
      } = row.result;
      await db
        .update(schema.backgroundJob)
        .set({ result: rest })
        .where(and(jobScope(organizationId), eq(schema.backgroundJob.id, jobId)));
    },

    async retry(organizationId, jobId) {
      const row = await findRow(organizationId, jobId);
      if (!row) throw notFoundError("Job");
      const [updated] = await db
        .update(schema.backgroundJob)
        .set({
          status: "pending",
          progress: 0,
          error: null,
          result: {},
        })
        .where(and(jobScope(organizationId), eq(schema.backgroundJob.id, jobId)))
        .returning();
      if (!updated) throw notFoundError("Job");
      return toJob(updated);
    },
    async delete(organizationId, jobId) {
      await db
        .delete(schema.backgroundJob)
        .where(and(jobScope(organizationId), eq(schema.backgroundJob.id, jobId)));
    },
  };
}
