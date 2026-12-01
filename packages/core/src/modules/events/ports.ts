import type { Page } from "../../shared/pagination";
import type { EventInput } from "./schemas";

export interface EventFunctionRequirement {
  readonly departmentId: string;
  readonly functionId: string;
}

export interface EventRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly seriesId: string | null;
  readonly title: string;
  readonly description: string | null;
  readonly kind: "service" | "event" | "rehearsal";
  readonly location: string | null;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly recurrence: string;
  readonly recurrenceInterval: number;
  readonly recurrenceEndsAt: Date | null;
  readonly isOverride: boolean;
  readonly isPublicShareEnabled: boolean;
  readonly publicShareToken: string | null;
  readonly publicShareAllowPdf: boolean;
  readonly publicShareUpdatedAt: Date | null;
  readonly departmentIds: readonly string[];
}

export interface CalendarFeedResult {
  readonly feedId: string;
  readonly organizationId: string;
  readonly personId: string;
  readonly ics: string;
  readonly fileName: string;
}

export interface CalendarFeedPort {
  loadByToken(token: string): Promise<CalendarFeedResult | null>;
}

export interface EventRepositoryPort {
  list(organizationId: string, filter: {
    from?: Date;
    to?: Date;
    kind?: EventRecord["kind"];
    departmentId?: string;
    search?: string;
    page: number;
    limit: number;
  }): Promise<Page<EventRecord>>;
  findById(organizationId: string, eventId: string): Promise<EventRecord | null>;
  /** Funções pedidas explicitamente para o evento (vazio = usar as do departamento). */
  listFunctionRequirements(
    organizationId: string,
    eventId: string,
  ): Promise<readonly EventFunctionRequirement[]>;
  listBySeries(organizationId: string, seriesId: string): Promise<readonly EventRecord[]>;
  create(organizationId: string, input: EventInput): Promise<EventRecord>;
  update(organizationId: string, eventId: string, patch: Partial<EventInput>): Promise<EventRecord>;
  updateSeries(organizationId: string, seriesId: string, patch: Partial<EventInput>): Promise<void>;
  markOverride(organizationId: string, eventId: string): Promise<void>;
  remove(organizationId: string, eventId: string): Promise<void>;
  removeSeries(organizationId: string, seriesId: string): Promise<void>;
}
