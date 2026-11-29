import { paginate, type Page } from "../../shared/pagination";
import type { ClockPort } from "../../shared/clock";
import type { SongInput } from "./schemas";
import type {
  SongFormation,
  SongRecord,
  SongRepositoryPort,
  SongSectionNote,
} from "./ports";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export function createInMemorySongRepository(clock: ClockPort): SongRepositoryPort {
  const songs: Mutable<SongRecord>[] = [];
  const notes: Mutable<SongSectionNote & { id: string; songId: string; organizationId: string }>[] = [];
  const formation: Mutable<SongFormation & { id: string; songId: string; organizationId: string }>[] = [];
  let sequence = 0;

  const scoped = (organizationId: string, songId: string): Mutable<SongRecord> | undefined =>
    songs.find((item) => item.organizationId === organizationId && item.id === songId);

  const toRecord = (organizationId: string, input: SongInput, order: number): Mutable<SongRecord> => ({
    id: `song-${++sequence}`,
    organizationId,
    title: input.title,
    artist: input.artist ?? null,
    tone: input.tone ?? null,
    capo: input.capo ?? 0,
    sortOrder: order,
    bpm: input.bpm ?? null,
    timeSignature: input.timeSignature ?? null,
    lyrics: input.lyrics ?? null,
    chords: input.chords ?? null,
    youtubeUrl: input.youtubeUrl ?? null,
    youtubeMusicUrl: input.youtubeMusicUrl ?? null,
    spotifyUrl: input.spotifyUrl ?? null,
    collection: input.collection ?? null,
    tags: [...new Set(input.tags ?? [])],
    createdAt: clock.now(),
    updatedAt: clock.now(),
  });

  return {
    async list(organizationId, filter) {
      let rows = songs.filter((item) => item.organizationId === organizationId);
      if (filter.search) {
        const term = filter.search.toLowerCase();
        rows = rows.filter((item) =>
          item.title.toLowerCase().includes(term) ||
          (item.artist ?? "").toLowerCase().includes(term) ||
          (item.tone ?? "").toLowerCase().includes(term),
        );
      }
      if (filter.tone) rows = rows.filter((item) => item.tone === filter.tone);
      if (filter.tag) rows = rows.filter((item) => item.tags.includes(filter.tag as string));
      if (filter.collection) rows = rows.filter((item) => item.collection === filter.collection);
      rows.sort((a, b) =>
        filter.sort === "title"
          ? a.title.localeCompare(b.title, "pt-BR")
          : a.sortOrder - b.sortOrder,
      );
      return paginate(rows, { page: filter.page, limit: filter.limit }) as Page<SongRecord>;
    },
    async listCollections(organizationId) {
      return [
        ...new Set(
          songs
            .filter((item) => item.organizationId === organizationId && item.collection)
            .map((item) => item.collection as string),
        ),
      ].sort((a, b) => a.localeCompare(b, "pt-BR"));
    },
    async findById(organizationId, songId) {
      const song = scoped(organizationId, songId);
      return song ? { ...song, tags: [...song.tags] } : null;
    },
    async create(organizationId, input) {
      const next = Math.max(-1, ...songs.filter((s) => s.organizationId === organizationId).map((s) => s.sortOrder)) + 1;
      const record = toRecord(organizationId, input, next);
      songs.push(record);
      return { ...record };
    },
    async update(organizationId, songId, patch) {
      const song = scoped(organizationId, songId);
      if (!song) throw new Error("Song not found.");
      Object.assign(song, patch, { updatedAt: clock.now() });
      return { ...song, tags: [...song.tags] };
    },
    async remove(organizationId, songId) {
      const index = songs.findIndex((item) => item.organizationId === organizationId && item.id === songId);
      if (index >= 0) songs.splice(index, 1);
    },
    async reorder(organizationId, orderedIds) {
      if (!orderedIds.length) return;
      for (const [index, id] of orderedIds.entries()) {
        const song = scoped(organizationId, id);
        if (song) song.sortOrder = index;
      }
    },
    async listNotes(organizationId, songId, departmentIds) {
      if (!departmentIds.length) return [];
      return notes
        .filter(
          (item) =>
            item.organizationId === organizationId &&
            item.songId === songId &&
            departmentIds.includes(item.departmentId),
        )
        .map(({ id: _id, songId: _songId, ...note }) => note);
    },
    async saveNotes(organizationId, songId, departmentId, next) {
      for (let index = notes.length - 1; index >= 0; index -= 1) {
        if (
          notes[index].organizationId === organizationId &&
          notes[index].songId === songId &&
          notes[index].departmentId === departmentId
        ) notes.splice(index, 1);
      }
      for (const note of next) {
        notes.push({
          id: `note-${++sequence}`,
          organizationId,
          songId,
          departmentId,
          sectionKey: note.sectionKey,
          sectionLabel: note.sectionLabel ?? null,
          note: note.note,
        });
      }
    },
    async listFormation(organizationId, songId, departmentIds) {
      if (!departmentIds.length) return [];
      return formation
        .filter(
          (item) =>
            item.organizationId === organizationId &&
            item.songId === songId &&
            departmentIds.includes(item.departmentId),
        )
        .map(({ id: _id, songId: _songId, ...row }) => row);
    },
    async saveFormation(organizationId, songId, departmentId, functionIds) {
      for (let index = formation.length - 1; index >= 0; index -= 1) {
        if (
          formation[index].organizationId === organizationId &&
          formation[index].songId === songId &&
          formation[index].departmentId === departmentId
        ) formation.splice(index, 1);
      }
      functionIds.forEach((functionId, sortOrder) => {
        formation.push({
          id: `formation-${++sequence}`,
          organizationId,
          songId,
          departmentId,
          functionId,
          functionName: functionId,
          sortOrder,
        });
      });
    },
  };
}
