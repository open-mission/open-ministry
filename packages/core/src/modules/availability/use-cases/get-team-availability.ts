import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { validationError } from "../../../shared/errors";
import { aggregateQuerySchema, type AggregateQueryInput } from "../schemas";
import { revealReason } from "../policy";
import { aggregateEntry } from "../repository";
import type { AvailabilityDeps } from "./types";

/** Admin sees the whole church, leaders only their departments, members only themselves. */
export async function getTeamAvailability(
  deps: AvailabilityDeps,
  actor: ActorContext,
  input: AggregateQueryInput,
) {
  const organizationId = requireOrganizationId(actor);
  const query = aggregateQuerySchema.parse(input);
  if (query.from > query.to) throw validationError("from must be before to.");
  let personIds: string[] | undefined;
  if (actor.role !== "owner" && actor.role !== "admin") {
    const visible = new Set<string>();
    if (actor.personId) visible.add(actor.personId);
    if (actor.ledDepartmentIds.length) {
      const managed = await deps.availability.listPersonIdsByDepartments(
        organizationId,
        actor.ledDepartmentIds,
      );
      managed.forEach((id) => visible.add(id));
    }
    personIds = [...visible];
  }
  if (query.departmentId) {
    const members = await deps.availability.listPersonIdsByDepartments(organizationId, [
      query.departmentId,
    ]);
    personIds = personIds ? personIds.filter((id) => members.includes(id)) : [...members];
  }
  // An empty explicit allow-list must never degrade into "no filter".
  if (personIds !== undefined && personIds.length === 0) return [];
  const blocks = await deps.availability.findByDate(organizationId, query.from, query.to, personIds);
  const ids = [...new Set(blocks.map((item) => item.personId))];
  const names = await deps.availability.listPersonNames(organizationId, ids);
  return blocks.map((item) =>
    aggregateEntry(item, names[item.personId] ?? item.personId, revealReason(actor, item.personId, item.reason)),
  );
}
