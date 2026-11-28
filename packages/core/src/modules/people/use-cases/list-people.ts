import { parsePagination } from "../../../shared/pagination";
import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import type { PeopleDeps } from "./types";
import type { ListPeopleInput } from "../schemas";

export async function listPeople(deps: PeopleDeps, actor: ActorContext, input: ListPeopleInput) {
  const organizationId = requireOrganizationId(actor);
  const page = parsePagination({ page: input.page, limit: input.limit });
  return deps.people.list(organizationId, { ...input, ...page });
}
