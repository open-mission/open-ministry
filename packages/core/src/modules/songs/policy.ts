import {
  isOrganizationAdmin,
  requireNotImpersonating,
  requireOrganizationId,
  type ActorContext,
} from "../../shared/actor";
import { forbiddenError } from "../../shared/errors";
import { assertModuleEnabled } from "../permissions/policy";
import type { PermissionRepositoryPort } from "../permissions/ports";
import type { DepartmentRepositoryPort } from "../departments/ports";

export interface SongAccessDeps {
  readonly permissions: PermissionRepositoryPort;
  readonly departments: DepartmentRepositoryPort;
}

export async function assertMusicModule(deps: SongAccessDeps, actor: ActorContext): Promise<string> {
  const organizationId = requireOrganizationId(actor);
  await assertModuleEnabled(deps.permissions, actor, "music");
  return organizationId;
}

/** Departments with the music module enabled that this actor can see. */
export async function accessibleMusicDepartments(
  deps: SongAccessDeps,
  actor: ActorContext,
  organizationId: string,
): Promise<readonly string[]> {
  const departments = await deps.departments.list(organizationId);
  const ids: string[] = [];
  for (const department of departments) {
    const modules = await deps.departments.listModules(organizationId, department.id);
    if (!modules.some((module) => module.moduleKey === "music" && module.enabled)) continue;
    if (isOrganizationAdmin(actor) || actor.departmentIds.includes(department.id)) {
      ids.push(department.id);
    }
  }
  return ids;
}

export function assertCanCreateSong(actor: ActorContext, musicDepartmentIds: readonly string[]): void {
  requireNotImpersonating(actor);
  if (isOrganizationAdmin(actor)) return;
  if (musicDepartmentIds.some((id) => actor.ledDepartmentIds.includes(id))) return;
  throw forbiddenError("Only administrators or leaders of a music department can create songs.");
}

/** updateSong/deleteSong follow the church policy: admin only by default. */
export function assertCanManageSong(actor: ActorContext): void {
  requireNotImpersonating(actor);
  if (!isOrganizationAdmin(actor)) {
    throw forbiddenError("Only church administrators can edit or delete songs.");
  }
}

export function assertCanWriteArrangement(actor: ActorContext, departmentId: string): void {
  requireNotImpersonating(actor);
  if (!isOrganizationAdmin(actor) && !actor.ledDepartmentIds.includes(departmentId)) {
    throw forbiddenError("Only the department leader or an administrator can write arrangements.");
  }
}

export async function assertCanReadSongs(
  deps: SongAccessDeps,
  actor: ActorContext,
  organizationId: string,
): Promise<void> {
  if (isOrganizationAdmin(actor)) return;
  const accessible = await accessibleMusicDepartments(deps, actor, organizationId);
  if (!accessible.length) {
    throw forbiddenError("You are not part of a department with the music module enabled.");
  }
}
