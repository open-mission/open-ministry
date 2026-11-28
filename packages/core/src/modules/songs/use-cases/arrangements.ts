import { forbiddenError, notFoundError } from "../../../shared/errors";
import type { ActorContext } from "../../../shared/actor";
import {
  accessibleMusicDepartments,
  assertCanReadSongs,
  assertCanWriteArrangement,
  assertMusicModule,
} from "../policy";
import { formationSchema, sectionNotesSchema } from "../schemas";
import type { SongDeps } from "./types";

async function assertWritableDepartment(
  deps: SongDeps,
  actor: ActorContext,
  organizationId: string,
  departmentId: string,
): Promise<void> {
  assertCanWriteArrangement(actor, departmentId);
  const accessible = await accessibleMusicDepartments(deps, actor, organizationId);
  if (!accessible.includes(departmentId)) {
    throw forbiddenError("Music is not enabled for this department.");
  }
}

export async function getArrangements(deps: SongDeps, actor: ActorContext, songId: string) {
  const organizationId = await assertMusicModule(deps, actor);
  await assertCanReadSongs(deps, actor, organizationId);
  if (!(await deps.songs.findById(organizationId, songId))) throw notFoundError("Song");
  const departmentIds = await accessibleMusicDepartments(deps, actor, organizationId);
  const [notes, formation] = await Promise.all([
    deps.songs.listNotes(organizationId, songId, departmentIds),
    deps.songs.listFormation(organizationId, songId, departmentIds),
  ]);
  return departmentIds.map((departmentId) => ({
    departmentId,
    notes: Object.fromEntries(
      notes
        .filter((note) => note.departmentId === departmentId)
        .map((note) => [note.sectionKey, note.note]),
    ),
    selectedFunctionIds: formation
      .filter((item) => item.departmentId === departmentId)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item) => item.functionId),
    functions: formation
      .filter((item) => item.departmentId === departmentId)
      .map((item) => ({ id: item.functionId, name: item.functionName })),
  }));
}

export async function saveSectionNotes(
  deps: SongDeps,
  actor: ActorContext,
  songId: string,
  input: unknown,
) {
  const organizationId = await assertMusicModule(deps, actor);
  if (!(await deps.songs.findById(organizationId, songId))) throw notFoundError("Song");
  const parsed = sectionNotesSchema.parse(input);
  await assertWritableDepartment(deps, actor, organizationId, parsed.departmentId);
  await deps.songs.saveNotes(organizationId, songId, parsed.departmentId, parsed.notes);
  return { songId, departmentId: parsed.departmentId, count: parsed.notes.length };
}

export async function saveFormation(
  deps: SongDeps,
  actor: ActorContext,
  songId: string,
  input: unknown,
) {
  const organizationId = await assertMusicModule(deps, actor);
  if (!(await deps.songs.findById(organizationId, songId))) throw notFoundError("Song");
  const parsed = formationSchema.parse(input);
  await assertWritableDepartment(deps, actor, organizationId, parsed.departmentId);
  const functions = await deps.departments.listFunctions(organizationId, parsed.departmentId);
  const allowed = new Set(functions.map((item) => item.id));
  const uniqueIds = [...new Set(parsed.functionIds)];
  if (uniqueIds.some((id) => !allowed.has(id))) {
    throw forbiddenError("Function does not belong to this department.");
  }
  await deps.songs.saveFormation(organizationId, songId, parsed.departmentId, uniqueIds);
  return { songId, departmentId: parsed.departmentId, functionIds: uniqueIds };
}
