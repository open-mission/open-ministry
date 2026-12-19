import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import type { CalendarEventPreview } from "../ports";
import type { EventDeps } from "./types";
import { evaluatePermission } from "../../permissions/policy";

/** Loads the small calendar-dialog projection and applies the same event-level RBAC. */
export async function getEventPreview(
  deps: EventDeps,
  actor: ActorContext,
  eventId: string,
): Promise<CalendarEventPreview | null> {
  if (!eventId?.trim()) return null;
  const organizationId = requireOrganizationId(actor);
  const event = await deps.events.findPreview(organizationId, eventId);
  if (!event) return null;
  if (event.kind === "rehearsal" && event.departments.length === 0) return null;

  const moduleKey = event.kind === "rehearsal" ? "rehearsals" : "agenda";
  const isOrganizationModuleEnabled = await deps.permissions.isModuleEnabled(organizationId, moduleKey);
  const [policy, grants, departments] = await Promise.all([
    deps.permissions.getPolicy(organizationId),
    deps.permissions.listActiveGrants({ organizationId, moduleKey, action: "read" }),
    Promise.all(event.departments.map(async (department) => ({
      id: department.id,
      active: (await deps.departments.listModules(organizationId, department.id))
        .some((module) => module.moduleKey === moduleKey && module.enabled),
    }))),
  ]);
  const grantDepartments = new Set(
    grants.filter((grant) => grant.grantedToUserId === actor.userId).map((grant) => grant.departmentId),
  );
  const allowed = evaluatePermission({
    moduleKey,
    action: "read",
    isOrganizationModuleEnabled,
    userRole: actor.role === "owner" ? "admin" : actor.role,
    userId: actor.userId,
    userPersonId: actor.personId,
    eventContext: {
      eventBelongsToOrganization: event.organizationId === organizationId,
      departmentIds: event.departments.map((department) => department.id),
      departments: departments.map((department) => ({
        departmentId: department.id,
        departmentBelongsToOrganization: true,
        isModuleActiveInDepartment: department.active,
        isUserMember: actor.departmentIds.includes(department.id),
        isUserLeader: actor.ledDepartmentIds.includes(department.id),
        hasActiveGrant: grantDepartments.has(department.id),
      })),
    },
  }, policy);
  if (!allowed) return null;

  const requirementsByDepartment = new Map<string, Set<string>>();
  for (const requirement of event.functionRequirements) {
    const functions = requirementsByDepartment.get(requirement.departmentId) ?? new Set<string>();
    functions.add(requirement.functionId);
    requirementsByDepartment.set(requirement.departmentId, functions);
  }
  const assignmentsByDepartment = new Map<string, typeof event.assignments>();
  for (const assignment of event.assignments) {
    assignmentsByDepartment.set(assignment.departmentId, [
      ...(assignmentsByDepartment.get(assignment.departmentId) ?? []),
      assignment,
    ]);
  }
  const departmentCoverage = event.departments.map((department) => {
    const configuredFunctions = requirementsByDepartment.get(department.id);
    const total = configuredFunctions?.size || department.functions.length;
    const assigned = new Set(
      (assignmentsByDepartment.get(department.id) ?? []).map((assignment) => assignment.functionId),
    ).size;
    return { departmentId: department.id, departmentName: department.name, assigned, total };
  });
  const seenSongs = new Set<string>();
  const songs: CalendarEventPreview["songs"] = [];
  const planItems: CalendarEventPreview["planItems"] = event.planItems.map((item) => {
    if (item.song && !seenSongs.has(item.song.id)) {
      seenSongs.add(item.song.id);
      songs.push(item.song);
    }
    return {
      id: item.id,
      order: item.order,
      type: item.type === "header" ? "header" : "item",
      title: item.title,
      description: item.description,
      durationSeconds: item.durationSeconds,
      leaderName: item.personName ?? item.customResponsible?.trim() ?? null,
      song: item.song,
    };
  });
  const departmentNameById = new Map(event.departments.map((department) => [department.id, department.name]));
  const assignments: CalendarEventPreview["assignments"] = event.assignments.map((assignment) => ({
    id: assignment.id,
    personName: assignment.personName ?? "Membro",
    functionName: assignment.functionName ?? "Função",
    departmentId: assignment.departmentId,
    departmentName: departmentNameById.get(assignment.departmentId) ?? "",
    isMine: Boolean(assignment.personUserId && assignment.personUserId === actor.userId),
  }));
  const total = departmentCoverage.reduce((sum, item) => sum + item.total, 0);
  const assigned = new Set(event.assignments.map((item) => item.functionId)).size;

  return {
    eventId: event.id,
    kind: event.kind,
    title: event.title,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt.toISOString(),
    location: event.location,
    description: event.description,
    href: `/events/${event.id}`,
    coverage: { assigned, total },
    departmentCoverage,
    assignments,
    songs,
    planItems,
  };
}
