import type { ActorContext } from "../../../shared/actor";
import { monthlyQuerySchema } from "../schemas";
import type { ScheduleDeps } from "./types";
import { assertScheduleModule } from "./access";

export async function getMonthlyGrid(deps: ScheduleDeps, actor: ActorContext, input: unknown) {
  const organizationId = await assertScheduleModule(deps, actor);
  const { from, to } = monthlyQuerySchema.parse(input);
  const events = await deps.events.list(organizationId, { from, to, page: 1, limit: 100 });
  const grids = await Promise.all(
    events.items.map(async (event) => {
      const assignments = await deps.schedules.listAssignments(organizationId, event.id);
      return {
        eventId: event.id,
        title: event.title,
        startsAt: event.startsAt,
        assignments: assignments.map((item) => ({
          id: item.id,
          departmentId: item.departmentId,
          functionId: item.functionId,
          personId: item.personId,
        })),
      };
    }),
  );
  return grids;
}
