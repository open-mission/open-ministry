import { requireOrganizationId, type ActorContext } from "../../../shared/actor";
import { notFoundError } from "../../../shared/errors";
import { getTeamAvailability } from "../../availability/use-cases/get-team-availability";
import { evaluatePermission } from "../../permissions/policy";
import type { AppDeps } from "../../../container";

export interface EventTeamsPerson {
  readonly name: string;
  readonly email: string | null;
  readonly image: string | null;
  readonly birthday: null;
  readonly userId: string | null;
}

export interface EventTeamsData {
  readonly departments: readonly {
    readonly id: string;
    readonly name: string;
    readonly members: readonly { readonly personId: string; readonly isLeader: boolean; readonly person: EventTeamsPerson }[];
    readonly functions: readonly { readonly id: string; readonly name: string }[];
  }[];
  readonly assignments: readonly {
    readonly id: string;
    readonly departmentId: string;
    readonly functionId: string;
    readonly personId: string;
    readonly person: EventTeamsPerson;
    readonly function: { readonly name: string };
  }[];
  readonly unavailablePeopleMap: Readonly<Record<string, { readonly isBlocked: boolean; readonly reason: string | null }>>;
  readonly currentUserId: string;
  readonly isAdmin: boolean;
}

/** Returns the minimal team editor projection after the agenda read permission check. */
export async function getEventTeams(
  deps: AppDeps,
  actor: ActorContext,
  eventId: string,
): Promise<EventTeamsData> {
  const organizationId = requireOrganizationId(actor);
  const isAdmin = actor.role === "admin" || actor.role === "owner";
  const [event, isOrganizationModuleEnabled, policy, activeDepartments] = await Promise.all([
    deps.events.findTeams(organizationId, eventId),
    deps.permissions.isModuleEnabled(organizationId, "agenda"),
    deps.permissions.getPolicy(organizationId),
    isAdmin || deps.departments.hasModuleInAny(organizationId, actor.departmentIds, "agenda"),
  ]);
  if (!event || event.organizationId !== organizationId || event.kind === "rehearsal") {
    throw notFoundError("Event");
  }
  const allowed = evaluatePermission({
    moduleKey: "agenda",
    action: "read",
    isOrganizationModuleEnabled,
    userRole: actor.role === "owner" ? "admin" : actor.role,
    userId: actor.userId,
    userPersonId: actor.personId,
    userHasAnyActiveDepartmentForModule: activeDepartments,
  }, policy);
  if (!allowed) throw notFoundError("Event");

  const requirementsByDepartment = new Map<string, Set<string>>();
  for (const requirement of event.functionRequirements) {
    const functions = requirementsByDepartment.get(requirement.departmentId) ?? new Set<string>();
    functions.add(requirement.functionId);
    requirementsByDepartment.set(requirement.departmentId, functions);
  }
  const toPerson = (
    person: NonNullable<(typeof event.assignments)[number]["person"]>,
    emailAllowed: boolean,
  ): EventTeamsPerson => ({
    name: person.userName ?? person.name,
    email: emailAllowed ? person.email : null,
    image: person.userImage ?? person.image,
    birthday: null,
    userId: person.userId,
  });
  const departments = event.departments.map((department) => {
    const canManage = isAdmin || actor.ledDepartmentIds.includes(department.id);
    const configured = requirementsByDepartment.get(department.id);
    const functions = configured?.size
      ? department.functions.filter((fn) => configured.has(fn.id))
      : department.functions;
    return {
      id: department.id,
      name: department.name,
      functions: functions.map(({ id, name }) => ({ id, name })),
      members: department.members.flatMap((member) =>
        member.person && (canManage || member.isLeader)
          ? [{ personId: member.personId, isLeader: member.isLeader, person: toPerson(member.person, canManage) }]
          : []),
    };
  });
  const assignmentData = event.assignments.map((assignment) => ({
        id: assignment.id,
        departmentId: assignment.departmentId,
        functionId: assignment.functionId,
        personId: assignment.personId,
        person: assignment.person
          ? toPerson(assignment.person, false)
          : { name: "Pessoa", email: null, image: null, birthday: null, userId: null },
        function: { name: assignment.functionName ?? "" },
      }));

  const managed = new Set(event.departments
    .filter((department) => isAdmin || actor.ledDepartmentIds.includes(department.id))
    .map((department) => department.id));
  const relevantIds = new Set([
    ...departments.filter((department) => managed.has(department.id))
      .flatMap((department) => department.members.map((member) => member.personId)),
    ...assignmentData.filter((assignment) => managed.has(assignment.departmentId))
      .map((assignment) => assignment.personId),
  ]);
  const date = event.startsAt;
  const day = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")].join("-");
  const availability = relevantIds.size
    ? await getTeamAvailability(deps, actor, { from: day, to: day })
    : [];
  const hour = event.startsAt.getHours();
  const period = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  const unavailablePeopleMap: Record<string, { isBlocked: boolean; reason: string | null }> = {};
  for (const entry of availability) {
    if (relevantIds.has(entry.personId) && entry.isBlocked && (entry.allDay || entry.periods.includes(period))) {
      unavailablePeopleMap[entry.personId] = { isBlocked: true, reason: entry.reason };
    }
  }

  return { departments, assignments: assignmentData, unavailablePeopleMap, currentUserId: actor.userId, isAdmin };
}
