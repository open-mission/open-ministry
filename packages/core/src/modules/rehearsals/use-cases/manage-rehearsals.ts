import { notFoundError } from "../../../shared/errors";
import { type ActorContext } from "../../../shared/actor";
import { assertCanManageRehearsal, assertRehearsalsEnabled } from "../policy";
import { rehearsalSchema } from "../schemas";
import type { RehearsalDeps } from "./types";

export async function listRehearsals(deps: RehearsalDeps, actor: ActorContext, departmentId: string) {
  const organizationId = await assertRehearsalsEnabled(deps, actor, departmentId);
  const events = await deps.events.list(organizationId, {
    kind: "rehearsal",
    departmentId,
    page: 1,
    limit: 100,
  });
  return events.items;
}

export async function createRehearsal(deps: RehearsalDeps, actor: ActorContext, input: unknown) {
  const parsed = rehearsalSchema.parse(input);
  const organizationId = await assertRehearsalsEnabled(deps, actor, parsed.departmentId);
  assertCanManageRehearsal(actor, parsed.departmentId);
  const event = await deps.events.create(organizationId, {
    title: parsed.title,
    description: undefined,
    kind: "rehearsal",
    location: undefined,
    startsAt: parsed.startsAt,
    endsAt: parsed.endsAt,
    recurrence: "none",
    recurrenceInterval: 1,
    departmentIds: [parsed.departmentId],
  });
  await deps.audit.record({
    action: "rehearsals.created",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "event",
    targetId: event.id,
    summary: `Created rehearsal ${event.title}.`,
    organizationId,
    metadata: { departmentId: parsed.departmentId, songIds: parsed.songIds },
  });
  return event;
}

export async function deleteRehearsal(deps: RehearsalDeps, actor: ActorContext, eventId: string) {
  const organizationId = requireOrg(actor);
  const event = await deps.events.findById(organizationId, eventId);
  if (!event || event.kind !== "rehearsal") throw notFoundError("Rehearsal");
  const departmentId = event.departmentIds[0];
  if (!departmentId) throw notFoundError("Rehearsal");
  await assertRehearsalsEnabled(deps, actor, departmentId);
  assertCanManageRehearsal(actor, departmentId);
  await deps.events.remove(organizationId, eventId);
  return { id: eventId };
}

function requireOrg(actor: ActorContext): string {
  if (!actor.organizationId) throw notFoundError("Organization");
  return actor.organizationId;
}
