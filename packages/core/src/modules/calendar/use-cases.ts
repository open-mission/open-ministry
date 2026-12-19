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

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseBound(value: string | undefined, edge: "start" | "end"): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const normalized =
    DATE_ONLY_PATTERN.test(trimmed) && edge === "end"
      ? `${trimmed}T23:59:59.999Z`
      : trimmed;

  const time = Date.parse(normalized);
  return Number.isNaN(time) ? null : time;
}

export function parseCalendarRangeBounds(range?: CalendarRangeInput): {
  from: number | null;
  to: number | null;
} {
  return {
    from: parseBound(range?.from, "start"),
    to: parseBound(range?.to, "end"),
  };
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
  const bundle = await deps.calendar.getBundle(actor, range);

  const { from, to } = parseCalendarRangeBounds(range);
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