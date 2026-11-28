import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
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
  if (query.from > query.to) throw new Error("from must be before to.");
  let personIds: string[] | undefined;
  if (actor.role !== "owner" && actor.role !== "admin") {
    if (!actor.personId) return [];
    personIds = actor.ledDepartmentIds.length
      ? [actor.personId]
      : [actor.personId];
  }
  const blocks = await deps.availability.findByDate(organizationId, query.from, query.to, personIds);
  const ids = [...new Set(blocks.map((item) => item.personId))];
  const names = await deps.availability.listPersonNames(organizationId, ids);
  return blocks.map((item) =>
    aggregateEntry(item, names[item.personId] ?? item.personId, revealReason(actor, item.personId, item.reason)),
  );
}
