import "server-only";

import { and, asc, eq, ilike, inArray, isNotNull, or } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  validationError,
  type SongFormation,
  type SongInput,
  type SongRecord,
  type SongRepositoryPort,
  type SongSectionNote,
} from "@openministry/core";
import { escapeLikePattern } from "../../helpers";

function toSong(row: typeof schema.song.$inferSelect): SongRecord {
  return { ...row, tags: [...(row.tags ?? [])] };
}

async function assertSong(organizationId: string, songId: string): Promise<void> {
  const rows = await db
    .select({ id: schema.song.id })
    .from(schema.song)
    .where(and(eq(schema.song.organizationId, organizationId), eq(schema.song.id, songId)))
    .limit(1);
  if (!rows[0]) throw validationError("Song does not belong to the active organization.");
}

async function assertDepartment(organizationId: string, departmentId: string): Promise<void> {
  const rows = await db
    .select({ id: schema.department.id })
    .from(schema.department)
    .where(
      and(eq(schema.department.organizationId, organizationId), eq(schema.department.id, departmentId)),
    )
    .limit(1);
  if (!rows[0]) throw validationError("Department does not belong to the active organization.");
}

export function createDrizzleSongRepository(): SongRepositoryPort {
  return {
    async list(organizationId, filter) {
      const conditions = [eq(schema.song.organizationId, organizationId)];
      if (filter.search) {
        const term = `%${escapeLikePattern(filter.search)}%`;
        conditions.push(
          or(
            ilike(schema.song.title, term),
            ilike(schema.song.artist, term),
            ilike(schema.song.tone, term),
          )!,
        );
      }
      if (filter.tone) conditions.push(eq(schema.song.tone, filter.tone));
      if (filter.collection) conditions.push(eq(schema.song.collection, filter.collection));
      if (filter.tag) {
        // tags is jsonb; filter in memory after fetching the org-scoped page.
      }
      const where = and(...conditions);
      const total = await db.$count(schema.song, where);
      const rows = await db
        .select()
        .from(schema.song)
        .where(where)
        .orderBy(
          filter.sort === "title" ? asc(schema.song.title) : asc(schema.song.sortOrder),
        )
        .limit(filter.limit)
        .offset((filter.page - 1) * filter.limit);
      const items = rows
        .filter((row) => !filter.tag || (row.tags ?? []).includes(filter.tag))
        .map(toSong);
      return {
        items,
        meta: {
          page: filter.page,
          limit: filter.limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / filter.limit)),
          hasNext: filter.page * filter.limit < total,
        },
      };
    },
    async listCollections(organizationId) {
      const rows = await db
        .selectDistinct({ collection: schema.song.collection })
        .from(schema.song)
        .where(and(eq(schema.song.organizationId, organizationId), isNotNull(schema.song.collection)))
        .orderBy(asc(schema.song.collection));
      return rows.map((row) => row.collection as string);
    },
    async findById(organizationId, songId) {
      const rows = await db
        .select()
        .from(schema.song)
        .where(and(eq(schema.song.organizationId, organizationId), eq(schema.song.id, songId)))
        .limit(1);
      return rows[0] ? toSong(rows[0]) : null;
    },
    async create(organizationId, input: SongInput) {
      const rows = await db
        .select({ order: schema.song.sortOrder })
        .from(schema.song)
        .where(eq(schema.song.organizationId, organizationId));
      const next = Math.max(-1, ...rows.map((row) => row.order ?? 0)) + 1;
      const id = crypto.randomUUID();
      await db.insert(schema.song).values({
        id,
        organizationId,
        title: input.title,
        artist: input.artist ?? null,
        tone: input.tone ?? null,
        capo: input.capo ?? 0,
        sortOrder: next,
        bpm: input.bpm ?? null,
        timeSignature: input.timeSignature ?? null,
        lyrics: input.lyrics ?? null,
        chords: input.chords ?? null,
        youtubeUrl: input.youtubeUrl ?? null,
        youtubeMusicUrl: input.youtubeMusicUrl ?? null,
        spotifyUrl: input.spotifyUrl ?? null,
        collection: input.collection ?? null,
        tags: [...new Set(input.tags ?? [])],
      });
      const created = await this.findById(organizationId, id);
      if (!created) throw new Error("Failed to create song.");
      return created;
    },
    async update(organizationId, songId, patch) {
      await assertSong(organizationId, songId);
      await db
        .update(schema.song)
        .set({
          ...(patch.title ? { title: patch.title } : {}),
          ...(patch.artist !== undefined ? { artist: patch.artist ?? null } : {}),
          ...(patch.tone !== undefined ? { tone: patch.tone ?? null } : {}),
          ...(patch.capo !== undefined ? { capo: patch.capo } : {}),
          ...(patch.bpm !== undefined ? { bpm: patch.bpm ?? null } : {}),
          ...(patch.timeSignature !== undefined ? { timeSignature: patch.timeSignature ?? null } : {}),
          ...(patch.lyrics !== undefined ? { lyrics: patch.lyrics ?? null } : {}),
          ...(patch.chords !== undefined ? { chords: patch.chords ?? null } : {}),
          ...(patch.collection !== undefined ? { collection: patch.collection ?? null } : {}),
          ...(patch.tags !== undefined ? { tags: [...new Set(patch.tags)] } : {}),
        })
        .where(and(eq(schema.song.organizationId, organizationId), eq(schema.song.id, songId)));
      const updated = await this.findById(organizationId, songId);
      if (!updated) throw new Error("Song not found.");
      return updated;
    },
    async remove(organizationId, songId) {
      await db
        .delete(schema.song)
        .where(and(eq(schema.song.organizationId, organizationId), eq(schema.song.id, songId)));
    },
    async reorder(organizationId, orderedIds) {
      if (!orderedIds.length) return;
      const rows = await db
        .select({ id: schema.song.id })
        .from(schema.song)
        .where(
          and(eq(schema.song.organizationId, organizationId), inArray(schema.song.id, [...orderedIds])),
        );
      const allowed = new Set(rows.map((row) => row.id));
      for (const [index, id] of orderedIds.entries()) {
        if (!allowed.has(id)) continue;
        await db
          .update(schema.song)
          .set({ sortOrder: index })
          .where(and(eq(schema.song.organizationId, organizationId), eq(schema.song.id, id)));
      }
    },
    async listNotes(organizationId, songId, departmentIds) {
      if (!departmentIds.length) return [];
      await assertSong(organizationId, songId);
      const rows = await db
        .select()
        .from(schema.songSectionNote)
        .where(
          and(
            eq(schema.songSectionNote.organizationId, organizationId),
            eq(schema.songSectionNote.songId, songId),
            inArray(schema.songSectionNote.departmentId, [...departmentIds]),
          ),
        );
      return rows.map(
        (row): SongSectionNote => ({
          departmentId: row.departmentId,
          sectionKey: row.sectionKey,
          sectionLabel: row.sectionLabel,
          note: row.note,
        }),
      );
    },
    async saveNotes(organizationId, songId, departmentId, next) {
      await assertSong(organizationId, songId);
      await assertDepartment(organizationId, departmentId);
      await db
        .delete(schema.songSectionNote)
        .where(
          and(
            eq(schema.songSectionNote.organizationId, organizationId),
            eq(schema.songSectionNote.songId, songId),
            eq(schema.songSectionNote.departmentId, departmentId),
          ),
        );
      if (!next.length) return;
      await db.insert(schema.songSectionNote).values(
        next.map((note) => ({
          id: crypto.randomUUID(),
          organizationId,
          songId,
          departmentId,
          sectionKey: note.sectionKey,
          ...(note.sectionLabel ? { sectionLabel: note.sectionLabel } : {}),
          note: note.note,
        })),
      );
    },
    async listFormation(organizationId, songId, departmentIds) {
      if (!departmentIds.length) return [];
      await assertSong(organizationId, songId);
      const rows = await db
        .select({
          departmentId: schema.songFormationFunction.departmentId,
          functionId: schema.songFormationFunction.functionId,
          functionName: schema.departmentFunction.name,
          sortOrder: schema.songFormationFunction.sortOrder,
        })
        .from(schema.songFormationFunction)
        .innerJoin(
          schema.departmentFunction,
          eq(schema.departmentFunction.id, schema.songFormationFunction.functionId),
        )
        .where(
          and(
            eq(schema.songFormationFunction.organizationId, organizationId),
            eq(schema.songFormationFunction.songId, songId),
            inArray(schema.songFormationFunction.departmentId, [...departmentIds]),
          ),
        );
      return rows as readonly SongFormation[];
    },
    async saveFormation(organizationId, songId, departmentId, functionIds) {
      await assertSong(organizationId, songId);
      await assertDepartment(organizationId, departmentId);
      if (functionIds.length > 0) {
        const rows = await db
          .select({ id: schema.departmentFunction.id })
          .from(schema.departmentFunction)
          .where(
            and(
              eq(schema.departmentFunction.departmentId, departmentId),
              inArray(schema.departmentFunction.id, [...functionIds]),
            ),
          );
        if (rows.length !== new Set(functionIds).size) {
          throw validationError("Function does not belong to this department.");
        }
      }
      await db
        .delete(schema.songFormationFunction)
        .where(
          and(
            eq(schema.songFormationFunction.organizationId, organizationId),
            eq(schema.songFormationFunction.songId, songId),
            eq(schema.songFormationFunction.departmentId, departmentId),
          ),
        );
      if (!functionIds.length) return;
      await db.insert(schema.songFormationFunction).values(
        functionIds.map((functionId, index) => ({
          id: crypto.randomUUID(),
          organizationId,
          songId,
          departmentId,
          functionId,
          sortOrder: index,
        })),
      );
    },
  };
}

