import { parsePagination } from "../../../shared/pagination";
import type { ActorContext } from "../../../shared/actor";
import { assertTaskModule } from "../policy";
import { listTasksSchema } from "../schemas";
import type { TaskDeps } from "./types";

export async function listTasks(deps: TaskDeps, actor: ActorContext, input: unknown) {
  const organizationId = await assertTaskModule(deps, actor);
  const parsed = listTasksSchema.parse(input);
  const page = parsePagination({ page: parsed.page, limit: parsed.limit });
  return deps.tasks.list(organizationId, {
    viewer: actor,
    search: parsed.search,
    status: parsed.status,
    visibility: parsed.visibility,
    departmentId: parsed.departmentId,
    assigneeId: parsed.assigneeId,
    tab: parsed.tab,
    sort: parsed.sort,
    ...page,
  });
}
