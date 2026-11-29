import type { PlatformActor } from "../policy";
import { assertPlatformAccess } from "../policy";
import type { PlatformDeps } from "./types";

export async function listPlatformOrganizations(deps: PlatformDeps, actor: PlatformActor) {
  assertPlatformAccess(actor, "manage-organizations");
  return deps.platform.listOrganizations();
}
