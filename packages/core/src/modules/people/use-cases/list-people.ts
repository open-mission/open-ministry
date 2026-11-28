import { parsePagination, type Page } from "../../../shared/pagination";
import { isOrganizationAdmin, requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { canViewPerson } from "../policy";
import type { PersonRecord } from "../ports";
import type { PeopleDeps } from "./types";
import type { ListPeopleInput } from "../schemas";

/** Non-admins never receive third-party PII, even when a directory filter is used. */
function maskPerson(person: PersonRecord, actor: ActorContext): PersonRecord {
  const isSelf = person.userId !== null && person.userId === actor.userId;
  return {
    id: person.id,
    organizationId: person.organizationId,
    name: person.name,
    email: isSelf ? person.email : null,
    phone: isSelf ? person.phone : null,
    birthday: isSelf ? person.birthday : null,
    userId: isSelf ? person.userId : null,
    createdAt: person.createdAt,
    updatedAt: person.updatedAt,
  };
}

export async function listPeople(
  deps: PeopleDeps,
  actor: ActorContext,
  input: ListPeopleInput,
): Promise<Page<PersonRecord>> {
  const organizationId = requireOrganizationId(actor);
  const page = parsePagination({ page: input.page, limit: input.limit });
  const result = await deps.people.list(organizationId, { ...input, ...page });
  if (isOrganizationAdmin(actor)) return result;

  const visible = await Promise.all(
    result.items.map(async (person) => {
      const departmentIds = await deps.people.listDepartmentIds(organizationId, person.id);
      return canViewPerson(actor, person, departmentIds) ? maskPerson(person, actor) : null;
    }),
  );
  const items = visible.filter((item): item is PersonRecord => item !== null);
  return {
    items,
    meta: {
      ...result.meta,
      total: items.length,
      totalPages: Math.max(1, Math.ceil(items.length / result.meta.limit)),
      hasNext: false,
    },
  };
}
