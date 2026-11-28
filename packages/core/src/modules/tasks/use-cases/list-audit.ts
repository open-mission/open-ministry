import { parsePagination } from "../../../shared/pagination";
import type { ActorContext } from "../../../shared/actor";
import { assertTaskModule } from "../policy";
import { listTaskAuditSchema } from "../schemas";
import type { TaskDeps } from "./types";

export async function listTaskAudit(deps: TaskDeps, actor: ActorContext, input: unknown) {
  const organizationId = await assertTaskModule(deps, actor);
  const parsed = listTaskAuditSchema.parse(input);
  const page = parsePagination({ page: parsed.page, limit: parsed.limit });
  return deps.tasks.listAudit(organizationId, {
    viewer: actor,
    taskId: parsed.taskId,
    action: parsed.action,
    actorId: parsed.actorId,
    from: parsed.from,
    to: parsed.to,
    ...page,
  });
}
