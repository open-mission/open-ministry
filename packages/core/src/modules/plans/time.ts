import type { PlanItemRecord } from "./ports";

export interface TimedPlanItem extends PlanItemRecord {
  readonly calculatedStartTime: Date;
  readonly calculatedEndTime: Date;
  readonly timeLabel: string;
  readonly durationLabel: string;
}

const formatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
});

/** Sections have zero duration; items advance the clock from the event start. */
export function computePlanTimes(startsAt: Date, items: readonly PlanItemRecord[]): readonly TimedPlanItem[] {
  let cursor = startsAt.getTime();
  return items
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((item) => {
      const start = new Date(cursor);
      const durationMs = item.type === "header" ? 0 : item.durationSeconds * 1000;
      cursor += durationMs;
      const minutes = Math.floor(item.durationSeconds / 60);
      return {
        ...item,
        calculatedStartTime: start,
        calculatedEndTime: new Date(cursor),
        timeLabel: formatter.format(start),
        durationLabel: `${minutes} min`,
      };
    });
}
