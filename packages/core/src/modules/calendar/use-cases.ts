import { requireOrganizationId, requireScope, type ActorContext } from "../../shared/actor";
import {
  calendarRangeSchema,
  type CalendarBundle,
  type CalendarRangeInput,
} from "./schemas";
import type { CalendarRepositoryPort } from "./ports";

export interface CalendarDeps {
  readonly calendar: CalendarRepositoryPort;
}

function toTime(value: string | undefined): number | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

/**
 * Itens da agenda entre `from` e `to` (inclusive). Sem intervalo, devolve a
 * janela que o adaptador já produz.
 */
export async function getCalendarBundle(
  deps: CalendarDeps,
  actor: ActorContext,
  input: CalendarRangeInput,
): Promise<CalendarBundle> {
  requireScope(actor, "agenda:read");
  requireOrganizationId(actor);
  const range = calendarRangeSchema.parse(input ?? {});
  const bundle = await deps.calendar.getBundle(actor);

  const from = toTime(range.from);
  const to = toTime(range.to);
  if (from === null && to === null) return bundle;

  const items = bundle.items.filter((item) => {
    const start = Date.parse(item.startsAt);
    const end = Date.parse(item.endsAt);
    if (Number.isNaN(start)) return false;
    if (from !== null && (Number.isNaN(end) ? start : end) < from) return false;
    if (to !== null && start > to) return false;
    return true;
  });
  return { ...bundle, items };
}