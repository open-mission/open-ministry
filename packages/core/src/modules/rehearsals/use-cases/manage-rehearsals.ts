import { isOrganizationAdmin, requireNotImpersonating, requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { notFoundError } from "../../../shared/errors";
import { assertModuleEnabled } from "../../permissions/policy";
import { assertCanManageRehearsal, assertCanReadRehearsalDepartment, assertRehearsalsEnabled } from "../policy";
import { rehearsalSchema, saveRehearsalAlertsSchema, updateRehearsalSchema } from "../schemas";
import type { RehearsalDeps } from "./types";

export async function listRehearsals(deps: RehearsalDeps, actor: ActorContext, departmentId?: string) {
  if (departmentId) {
    assertCanReadRehearsalDepartment(actor, departmentId);
    const organizationId = await assertRehearsalsEnabled(deps, actor, departmentId);
    const events = await deps.events.list(organizationId, {
      kind: "rehearsal",
      departmentId,
      page: 1,
      limit: 100,
    });
    return events.items;
  }

  const organizationId = requireOrganizationId(actor);
  await assertModuleEnabled(deps.permissions, actor, "rehearsals");
  const departments = await deps.departments.list(organizationId);
  const accessible = isOrganizationAdmin(actor)
    ? departments
    : departments.filter((dept) => actor.departmentIds.includes(dept.id) || actor.ledDepartmentIds.includes(dept.id));
  const enabledIds = new Set<string>();
  for (const dept of accessible) {
    const modules = await deps.departments.listModules(organizationId, dept.id);
    if (modules.some((m) => m.moduleKey === "rehearsals" && m.enabled)) {
      enabledIds.add(dept.id);
    }
  }
  if (enabledIds.size === 0) return [];
  const events = await deps.events.list(organizationId, {
    kind: "rehearsal",
    page: 1,
    limit: 200,
  });
  return events.items.filter((event) => event.departmentIds.some((id) => enabledIds.has(id)));
}

export async function getRehearsal(deps: RehearsalDeps, actor: ActorContext, eventId: string) {
  const organizationId = requireOrganizationId(actor);
  const event = await deps.events.findById(organizationId, eventId);
  if (!event || event.kind !== "rehearsal") throw notFoundError("Rehearsal");
  const departmentId = event.departmentIds[0];
  if (!departmentId) throw notFoundError("Rehearsal");
  assertCanReadRehearsalDepartment(actor, departmentId);
  await assertRehearsalsEnabled(deps, actor, departmentId);
  return event;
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

export async function updateRehearsal(
  deps: RehearsalDeps,
  actor: ActorContext,
  eventId: string,
  input: unknown,
) {
  const organizationId = requireOrganizationId(actor);
  const current = await deps.events.findById(organizationId, eventId);
  if (!current || current.kind !== "rehearsal") throw notFoundError("Rehearsal");
  const departmentId = current.departmentIds[0];
  if (!departmentId) throw notFoundError("Rehearsal");
  await assertRehearsalsEnabled(deps, actor, departmentId);
  assertCanManageRehearsal(actor, departmentId);

  const parsed = updateRehearsalSchema.parse(input);
  const updated = await deps.events.update(organizationId, eventId, {
    title: parsed.title,
    startsAt: parsed.startsAt,
    endsAt: parsed.endsAt,
  });
  await deps.audit.record({
    action: "rehearsals.updated",
    actorUserId: actor.userId,
    actorEmail: actor.email,
    targetType: "event",
    targetId: eventId,
    summary: `Updated rehearsal ${updated.title}.`,
    organizationId,
    metadata: { departmentId, songIds: parsed.songIds },
  });
  return updated;
}

export async function deleteRehearsal(deps: RehearsalDeps, actor: ActorContext, eventId: string) {
  const organizationId = requireOrganizationId(actor);
  const event = await deps.events.findById(organizationId, eventId);
  if (!event || event.kind !== "rehearsal") throw notFoundError("Rehearsal");
  const departmentId = event.departmentIds[0];
  if (!departmentId) throw notFoundError("Rehearsal");
  await assertRehearsalsEnabled(deps, actor, departmentId);
  assertCanManageRehearsal(actor, departmentId);
  await deps.events.remove(organizationId, eventId);
  return { id: eventId };
}

export async function getRehearsalAlerts(
  deps: RehearsalDeps,
  actor: ActorContext,
  departmentId: string,
) {
  assertCanReadRehearsalDepartment(actor, departmentId);
  const organizationId = await assertRehearsalsEnabled(deps, actor, departmentId);
  return deps.rehearsalAlerts.listRules(organizationId, departmentId);
}

export async function saveRehearsalAlerts(
  deps: RehearsalDeps,
  actor: ActorContext,
  departmentId: string,
  input: unknown,
) {
  const organizationId = await assertRehearsalsEnabled(deps, actor, departmentId);
  assertCanManageRehearsal(actor, departmentId);
  requireNotImpersonating(actor);
  const payload = Array.isArray(input) ? { rules: input } : input;
  const parsed = saveRehearsalAlertsSchema.parse(payload);
  return deps.rehearsalAlerts.saveRules(organizationId, departmentId, parsed.rules);
}

export async function resetRehearsalAlerts(
  deps: RehearsalDeps,
  actor: ActorContext,
  departmentId: string,
) {
  const organizationId = await assertRehearsalsEnabled(deps, actor, departmentId);
  assertCanManageRehearsal(actor, departmentId);
  requireNotImpersonating(actor);
  return deps.rehearsalAlerts.resetRules(organizationId, departmentId);
}
