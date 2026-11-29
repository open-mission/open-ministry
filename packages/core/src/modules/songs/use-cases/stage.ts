import { notFoundError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import { accessibleMusicDepartments, assertCanReadSongs, assertMusicModule } from "../policy";
import { parseSongSections } from "../chords";
import type { SongRecord } from "../ports";
import type { SongDeps } from "./types";

function versionHash(value: string): string {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(index)) | 0;
  }
  return (hash >>> 0).toString(36);
}

export interface StageSong {
  readonly id: string;
  readonly title: string;
  readonly artist: string | null;
  readonly tone: string | null;
  readonly capo: number;
  readonly bpm: number | null;
  readonly timeSignature: string | null;
  readonly collection: string | null;
  readonly tags: readonly string[];
  readonly sections: readonly { readonly key: string; readonly name: string; readonly lines: readonly string[] }[];
  readonly notes: Readonly<Record<string, string>>;
  readonly formation: readonly { readonly functionId: string; readonly name: string }[];
  readonly updatedAt: Date;
  readonly version: string;
}

async function toStage(deps: SongDeps, actor: ActorContext, organizationId: string, song: SongRecord): Promise<StageSong> {
  const departmentIds = await accessibleMusicDepartments(deps, actor, organizationId);
  const [notes, formation] = await Promise.all([
    deps.songs.listNotes(organizationId, song.id, departmentIds),
    deps.songs.listFormation(organizationId, song.id, departmentIds),
  ]);
  const source = [song.id, song.title, song.artist ?? "", song.tone ?? "", song.capo, song.lyrics ?? "", song.chords ?? "", song.updatedAt.toISOString(), ...departmentIds].join("|");
  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    tone: song.tone,
    capo: song.capo,
    bpm: song.bpm,
    timeSignature: song.timeSignature,
    collection: song.collection,
    tags: [...song.tags],
    sections: parseSongSections(song.chords ?? song.lyrics).map((section, index) => ({
      key: `${section.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "secao"}#${index + 1}`,
      name: section.name,
      lines: [...section.lines],
    })),
    notes: Object.fromEntries(notes.map((note) => [note.sectionKey, note.note])),
    formation: formation.map((item) => ({ functionId: item.functionId, name: item.functionName })),
    updatedAt: song.updatedAt,
    version: versionHash(source),
  };
}

export async function getStageSong(deps: SongDeps, actor: ActorContext, songId: string): Promise<StageSong> {
  const organizationId = await assertMusicModule(deps, actor);
  await assertCanReadSongs(deps, actor, organizationId);
  const song = await deps.songs.findById(organizationId, songId);
  if (!song) throw notFoundError("Song");
  return toStage(deps, actor, organizationId, song);
}

export async function getOfflineSongs(deps: SongDeps, actor: ActorContext, limit = 100): Promise<readonly StageSong[]> {
  const organizationId = await assertMusicModule(deps, actor);
  await assertCanReadSongs(deps, actor, organizationId);
  const page = Math.min(Math.max(limit, 1), 100);
  const result = await deps.songs.list(organizationId, { sort: "sortOrder", page: 1, limit: page });
  return Promise.all(result.items.map((song) => toStage(deps, actor, organizationId, song)));
}
