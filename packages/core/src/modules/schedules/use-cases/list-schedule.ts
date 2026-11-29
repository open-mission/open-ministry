import type { ActorContext } from "../../../shared/actor";
import type { ScheduleDeps } from "./types";
import { assertScheduleModule } from "./access";

export async function listSchedule(deps: ScheduleDeps, actor: ActorContext, eventId: string) {
  const organizationId = await assertScheduleModule(deps, actor);
  const assignments = await deps.schedules.listAssignments(organizationId, eventId);
  const ids = assignments.map((item) => item.id);
  const [responses, substitutions] = await Promise.all([
    deps.schedules.listResponses(organizationId, ids),
    deps.schedules.listSubstitutions(organizationId, ids),
  ]);
  return {
    assignments: assignments.map((assignment) => ({
      ...assignment,
      response: responses.find((item) => item.assignmentId === assignment.id) ?? null,
      substitution: substitutions.find((item) => item.assignmentId === assignment.id) ?? null,
    })),
  };
}
