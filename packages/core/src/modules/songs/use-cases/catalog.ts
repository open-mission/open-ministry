import { parsePagination } from "../../../shared/pagination";
import { notFoundError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import {
  accessibleMusicDepartments,
  assertCanCreateSong,
  assertCanManageSong,
  assertCanReadSongs,
  assertMusicModule,
} from "../policy";
import { listSongsSchema, reorderSongsSchema, songSchema } from "../schemas";
import type { SongDeps } from "./types";

export async function listSongs(deps: SongDeps, actor: ActorContext, input: unknown) {
  const organizationId = await assertMusicModule(deps, actor);
  await assertCanReadSongs(deps, actor, organizationId);
  const parsed = listSongsSchema.parse(input);
  const page = parsePagination({ page: parsed.page, limit: parsed.limit });
  return deps.songs.list(organizationId, { ...parsed, ...page });
}

export async function listCollections(deps: SongDeps, actor: ActorContext) {
  const organizationId = await assertMusicModule(deps, actor);
  await assertCanReadSongs(deps, actor, organizationId);
  return deps.songs.listCollections(organizationId);
}

export async function getSong(deps: SongDeps, actor: ActorContext, songId: string) {
  const organizationId = await assertMusicModule(deps, actor);
  await assertCanReadSongs(deps, actor, organizationId);
  const song = await deps.songs.findById(organizationId, songId);
  if (!song) throw notFoundError("Song");
  return song;
}

export async function listSongUsage(deps: SongDeps, actor: ActorContext) {
  const organizationId = await assertMusicModule(deps, actor);
  await assertCanReadSongs(deps, actor, organizationId);
  return deps.songUsage.listUsage(organizationId);
}

export async function getSongUsage(deps: SongDeps, actor: ActorContext, songId: string) {
  const organizationId = await assertMusicModule(deps, actor);
  await assertCanReadSongs(deps, actor, organizationId);
  const song = await deps.songs.findById(organizationId, songId);
  if (!song) throw notFoundError("Song");
  return deps.songUsage.getSongUsage(organizationId, songId);
}

export async function createSong(deps: SongDeps, actor: ActorContext, input: unknown) {
  const organizationId = await assertMusicModule(deps, actor);
  const parsed = songSchema.parse(input);
  const musicDepartments = await accessibleMusicDepartments(deps, actor, organizationId);
  assertCanCreateSong(actor, musicDepartments);
  const song = await deps.songs.create(organizationId, parsed);
  await deps.audit.record({
    action: "songs.created",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "song",
    targetId: song.id,
    summary: `Created song ${song.title}.`,
    organizationId,
  });
  return song;
}

export async function updateSong(
  deps: SongDeps,
  actor: ActorContext,
  songId: string,
  input: unknown,
) {
  const organizationId = await assertMusicModule(deps, actor);
  assertCanManageSong(actor);
  const patch = songSchema.partial().parse(input);
  return deps.songs.update(organizationId, songId, patch);
}

export async function deleteSong(deps: SongDeps, actor: ActorContext, songId: string) {
  const organizationId = await assertMusicModule(deps, actor);
  assertCanManageSong(actor);
  await deps.songs.remove(organizationId, songId);
  return { id: songId };
}

export async function reorderSongs(deps: SongDeps, actor: ActorContext, input: unknown) {
  const organizationId = await assertMusicModule(deps, actor);
  assertCanManageSong(actor);
  const { orderedIds } = reorderSongsSchema.parse(input);
  await deps.songs.reorder(organizationId, orderedIds);
  return { orderedIds };
}
