import { parsePagination } from "../../../shared/pagination";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { listEventsSchema, type ListEventsInput } from "../schemas";
import type { EventDeps } from "./types";

export async function listEvents(deps: EventDeps, actor: ActorContext, input: ListEventsInput) {
  const organizationId = requireOrganizationId(actor);
  const parsed = listEventsSchema.parse(input);
  const page = parsePagination({ page: parsed.page, limit: parsed.limit });
  let rows = (await deps.events.list(organizationId, { ...parsed, ...page })).items;
  if (!actor.departmentIds.length && actor.role !== "owner" && actor.role !== "admin") {
    rows = [];
  }
  return rows;
}
