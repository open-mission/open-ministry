import { requireNotImpersonating, requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { assertModuleEnabled } from "../../permissions/policy";
import type { ScheduleDeps } from "./types";

/** Every schedule mutation and read is behind the church-level schedules module. */
export async function assertScheduleModule(deps: ScheduleDeps, actor: ActorContext): Promise<string> {
  const organizationId = requireOrganizationId(actor);
  requireNotImpersonating(actor);
  await assertModuleEnabled(deps.permissions, actor, "schedules");
  return organizationId;
}
