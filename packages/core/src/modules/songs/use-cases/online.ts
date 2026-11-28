import { notFoundError } from "../../../shared/errors";
import { requireNotImpersonating, type ActorContext } from "../../../shared/actor";
import {
  accessibleMusicDepartments,
  assertCanCreateSong,
  assertCanReadSongs,
  assertMusicModule,
} from "../policy";
import {
  importOnlineSchema,
  onlineQuerySchema,
  songSchema,
  transposeSchema,
} from "../schemas";
import { normalizeTone, semitonesBetween, transposeChordPro } from "../chords";
import type { SongDeps } from "./types";

export async function searchOnline(deps: SongDeps, actor: ActorContext, input: unknown) {
  const organizationId = await assertMusicModule(deps, actor);
  const parsed = onlineQuerySchema.parse(input);
  const musicDepartments = await accessibleMusicDepartments(deps, actor, organizationId);
  assertCanCreateSong(actor, musicDepartments);
  requireNotImpersonating(actor);
  return deps.lyrics.search(parsed.query);
}

export async function importOnlineSong(deps: SongDeps, actor: ActorContext, input: unknown) {
  const organizationId = await assertMusicModule(deps, actor);
  const parsed = importOnlineSchema.parse(input);
  const musicDepartments = await accessibleMusicDepartments(deps, actor, organizationId);
  assertCanCreateSong(actor, musicDepartments);
  requireNotImpersonating(actor);
  const details = await deps.lyrics.getDetails(parsed.externalId);
  if (!details) throw notFoundError("Online song");
  return deps.songs.create(
    organizationId,
    songSchema.parse({
      title: details.title,
      artist: details.artist ?? undefined,
      tone: details.tone ?? undefined,
      lyrics: details.lyrics ?? undefined,
      chords: details.chords ?? undefined,
    }),
  );
}

export async function transposeSong(deps: SongDeps, actor: ActorContext, songId: string, input: unknown) {
  const organizationId = await assertMusicModule(deps, actor);
  await assertCanReadSongs(deps, actor, organizationId);
  const song = await deps.songs.findById(organizationId, songId);
  if (!song) throw notFoundError("Song");
  const parsed = transposeSchema.parse(input);
  const currentTone = normalizeTone(song.tone ?? "C");
  const semitones = parsed.semitones ?? (parsed.tone ? semitonesBetween(currentTone, parsed.tone) : 0);
  return {
    semitones,
    fromTone: currentTone,
    toTone: normalizeTone(parsed.tone ?? currentTone),
    content: transposeChordPro(song.chords ?? "", semitones),
  };
}
