import { paginate, type Page } from "../../shared/pagination";
import type { EventRecord, EventRepositoryPort } from "./ports";
import type { EventInput as Input } from "./schemas";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export function createInMemoryEventRepository(): EventRepositoryPort {
  const events: Mutable<EventRecord>[] = [];
  let sequence = 0;

  const scoped = (organizationId: string, eventId: string): Mutable<EventRecord> | undefined =>
    events.find((item) => item.organizationId === organizationId && item.id === eventId);

  return {
    async findPreview(organizationId, eventId) {
      const event = scoped(organizationId, eventId);
      if (!event) return null;
      return {
        id: event.id,
        organizationId,
        title: event.title,
        description: event.description,
        location: event.location,
        startsAt: event.startsAt,
        kind: event.kind,
        endsAt: event.endsAt,
        departments: [],
        functionRequirements: [],
        assignments: [],
        planItems: [],
      };
    },
    async findTeams(organizationId, eventId) {
      const event = scoped(organizationId, eventId);
      if (!event) return null;
      return {
        id: event.id,
        organizationId,
        startsAt: event.startsAt,
        kind: event.kind,
        departments: [],
        functionRequirements: [],
        assignments: [],
      };
    },
    async list(organizationId, filter) {
      let rows = events.filter((item) => item.organizationId === organizationId);
      if (filter.from) rows = rows.filter((item) => item.endsAt >= (filter.from as Date));
      if (filter.to) rows = rows.filter((item) => item.startsAt <= (filter.to as Date));
      if (filter.kind) rows = rows.filter((item) => item.kind === filter.kind);
      if (filter.departmentId) {
        rows = rows.filter((item) => item.departmentIds.includes(filter.departmentId as string));
      }
      rows.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
      const page = paginate(rows, { page: filter.page, limit: filter.limit });
      return page as Page<EventRecord>;
    },
    async findById(organizationId, eventId) {
      const event = scoped(organizationId, eventId);
      return event ? { ...event, departmentIds: [...event.departmentIds] } : null;
    },
    async listFunctionRequirements(organizationId, eventId) {
      if (!scoped(organizationId, eventId)) return [];
      return [];
    },
    async listBySeries(organizationId, seriesId) {
      return events
        .filter((item) => item.organizationId === organizationId && item.seriesId === seriesId)
        .map((item) => ({ ...item }));
    },
    async create(organizationId, input: Input) {
      const record: Mutable<EventRecord> = {
        id: `event-${++sequence}`,
        organizationId,
        seriesId: input.recurrence === "none" ? null : `series-${sequence}`,
        title: input.title,
        description: input.description ?? null,
        kind: input.kind,
        location: input.location ?? null,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        recurrence: input.recurrence,
        recurrenceInterval: input.recurrenceInterval,
        recurrenceEndsAt: input.recurrenceEndsAt ?? null,
        isOverride: false,
        isPublicShareEnabled: false,
        publicShareToken: null,
        publicShareAllowPdf: true,
        publicShareUpdatedAt: null,
        departmentIds: [...input.departmentIds],
      };
      events.push(record);
      return { ...record };
    },
    async update(organizationId, eventId, patch) {
      const event = scoped(organizationId, eventId);
      if (!event) throw new Error(`Event ${eventId} not found.`);
      Object.assign(event, patch);
      return { ...event };
    },
    async updateSeries(organizationId, seriesId, patch) {
      for (const event of events) {
        if (event.organizationId === organizationId && event.seriesId === seriesId && !event.isOverride) {
          Object.assign(event, patch);
        }
      }
    },
    async markOverride(organizationId, eventId) {
      const event = scoped(organizationId, eventId);
      if (event) event.isOverride = true;
    },
    async remove(organizationId, eventId) {
      const index = events.findIndex(
        (item) => item.organizationId === organizationId && item.id === eventId,
      );
      if (index >= 0) events.splice(index, 1);
    },
    async removeSeries(organizationId, seriesId) {
      for (let index = events.length - 1; index >= 0; index -= 1) {
        if (events[index].organizationId === organizationId && events[index].seriesId === seriesId) {
          events.splice(index, 1);
        }
      }
    },
  };
}

