import { conflictError } from "../../../shared/errors";
import type { EventRecord } from "../../events/ports";
import type { ScheduleDeps } from "./types";

function periodForHour(hour: number): "morning" | "afternoon" | "evening" {
  return hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
}

/** Date exceptions win over the weekly grid; no weekly entry means not available. */
export async function assertPersonAvailable(
  deps: ScheduleDeps,
  organizationId: string,
  personId: string,
  event: EventRecord,
): Promise<void> {
  const dateKey = event.startsAt.toISOString().slice(0, 10);
  const period = periodForHour(event.startsAt.getHours());
  const blocks = await deps.availability.listUnavailability(organizationId, personId);
  const block = blocks.find(
    (item) => item.date === dateKey && (item.allDay || item.periods.includes(period)),
  );
  if (block) throw conflictError("Volunteer is unavailable for this event.");
}
