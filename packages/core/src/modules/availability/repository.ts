import type { ClockPort } from "../../shared/clock";
import type { AvailabilityPeriod, SaveWeeklyInput, UnavailabilityInput } from "./schemas";
import type {
  AggregateEntry,
  AvailabilityRepositoryPort,
  UnavailabilityRecord,
  WeeklyDayRecord,
} from "./ports";

export function emptyWeek(): readonly WeeklyDayRecord[] {
  return Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    periods: [] as readonly AvailabilityPeriod[],
    notes: null,
    informed: false,
    updatedAt: null,
  }));
}

export function createInMemoryAvailabilityRepository(
  clock: ClockPort,
  seed: { departmentMembers?: Readonly<Record<string, readonly string[]>> } = {},
): AvailabilityRepositoryPort {
  const departmentMembers = seed.departmentMembers ?? {};
  const weekly = new Map<string, WeeklyDayRecord[]>();
  const blocks: UnavailabilityRecord[] = [];
  const names = new Map<string, Readonly<Record<string, string>>>();
  let sequence = 0;
  const key = (organizationId: string, personId: string) => `${organizationId}:${personId}`;

  return {
    async getWeekly(organizationId, personId) {
      const stored = weekly.get(key(organizationId, personId)) ?? [];
      return emptyWeek().map((day) => {
        const saved = stored.find((item) => item.dayOfWeek === day.dayOfWeek);
        return saved ?? day;
      });
    },
    async saveWeekly(organizationId, personId, input: SaveWeeklyInput) {
      const rows = input.days.map((day) => ({
        dayOfWeek: day.dayOfWeek,
        periods: [...day.periods] as readonly AvailabilityPeriod[],
        notes: day.notes ?? input.generalNotes ?? null,
        informed: day.periods.length > 0,
        updatedAt: clock.now(),
      }));
      weekly.set(key(organizationId, personId), rows);
    },
    async listUnavailability(organizationId, personId) {
      return blocks
        .filter((item) => item.organizationId === organizationId && item.personId === personId)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((item) => ({ ...item }));
    },
    async findUnavailability(organizationId, personId, date) {
      const item = blocks.find(
        (entry) =>
          entry.organizationId === organizationId && entry.personId === personId && entry.date === date,
      );
      return item ? { ...item } : null;
    },
    async saveUnavailability(organizationId, personId, input: UnavailabilityInput) {
      const existing = blocks.find(
        (item) =>
          item.organizationId === organizationId && item.personId === personId && item.date === input.date,
      );
      if (existing) {
        Object.assign(existing, {
          reason: input.reason ?? null,
          allDay: input.allDay ?? true,
          periods: [...(input.periods ?? [])],
        });
        return { ...existing };
      }
      const record: UnavailabilityRecord = {
        id: `block-${++sequence}`,
        organizationId,
        personId,
        date: input.date,
        reason: input.reason ?? null,
        allDay: input.allDay ?? true,
        periods: [...(input.periods ?? [])],
        createdAt: clock.now(),
      };
      blocks.push(record);
      return { ...record };
    },
    async deleteUnavailability(organizationId, personId, id) {
      const index = blocks.findIndex(
        (item) => item.organizationId === organizationId && item.personId === personId && item.id === id,
      );
      if (index >= 0) blocks.splice(index, 1);
    },
    async findByDate(organizationId, from, to, personIds) {
      if (personIds !== undefined && personIds.length === 0) return [];
      return blocks
        .filter(
          (item) =>
            item.organizationId === organizationId &&
            item.date >= from &&
            item.date <= to &&
            (!personIds || personIds.includes(item.personId)),
        )
        .map((item) => ({ ...item }));
    },
    async listPersonNames(organizationId, personIds) {
      const source = names.get(organizationId) ?? {};
      return Object.fromEntries(personIds.map((id) => [id, source[id] ?? id]));
    },
    async listDepartmentIds() {
      return [];
    },
    async listPersonIdsByDepartments(_organizationId, departmentIds) {
      return [...new Set(departmentIds.flatMap((id) => [...(departmentMembers[id] ?? [])]))];
    },
  };
}

export const aggregateEntry = (
  item: UnavailabilityRecord,
  personName: string,
  reason: string | null,
): AggregateEntry => ({
  personId: item.personId,
  personName,
  date: item.date,
  isBlocked: true,
  reason,
  allDay: item.allDay,
  periods: item.periods,
});
