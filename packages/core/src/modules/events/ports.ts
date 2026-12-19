import type { Page } from "../../shared/pagination";
import type { EventInput } from "./schemas";

export interface EventFunctionRequirement {
  readonly departmentId: string;
  readonly functionId: string;
}

export interface EventPreviewRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly title: string;
  readonly description: string | null;
  readonly kind: "service" | "event" | "rehearsal";
  readonly location: string | null;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly departments: readonly {
    readonly id: string;
    readonly name: string;
    readonly functions: readonly { readonly id: string }[];
  }[];
  readonly functionRequirements: readonly { readonly departmentId: string; readonly functionId: string }[];
  readonly assignments: readonly {
    readonly id: string;
    readonly departmentId: string;
    readonly functionId: string;
    readonly personName: string | null;
    readonly personUserId: string | null;
    readonly functionName: string | null;
  }[];
  readonly planItems: readonly {
    readonly id: string;
    readonly order: number;
    readonly type: string;
    readonly title: string;
    readonly description: string | null;
    readonly durationSeconds: number;
    readonly personName: string | null;
    readonly customResponsible: string | null;
    readonly song: {
      readonly id: string;
      readonly title: string;
      readonly artist: string | null;
      readonly tone: string | null;
      readonly bpm: number | null;
    } | null;
  }[];
}

export interface EventTeamsRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly startsAt: Date;
  readonly kind: EventRecord["kind"];
  readonly departments: readonly {
    readonly id: string;
    readonly name: string;
    readonly members: readonly { readonly personId: string; readonly isLeader: boolean; readonly person: EventTeamsPersonRecord | null }[];
    readonly functions: readonly { readonly id: string; readonly name: string }[];
  }[];
  readonly functionRequirements: readonly { readonly departmentId: string; readonly functionId: string }[];
  readonly assignments: readonly {
    readonly id: string;
    readonly departmentId: string;
    readonly functionId: string;
    readonly personId: string;
    readonly person: EventTeamsPersonRecord | null;
    readonly functionName: string | null;
  }[];
}

export interface EventTeamsPersonRecord {
  readonly id: string;
  readonly name: string;
  readonly email: string | null;
  readonly image: string | null;
  readonly userId: string | null;
  readonly userName: string | null;
  readonly userImage: string | null;
}

export interface CalendarEventPreview {
  eventId: string;
  kind: string;
  title: string;
  startsAt: string;
  endsAt: string;
  location: string | null;
  description: string | null;
  href: string;
  coverage: { assigned: number; total: number };
  departmentCoverage?: { departmentId: string; departmentName: string; assigned: number; total: number }[];
  assignments: { id: string; personName: string; functionName: string; departmentId?: string; departmentName: string; isMine: boolean }[];
  songs: { id: string; title: string; artist: string | null; tone: string | null; bpm: number | null }[];
  planItems: { id: string; order: number; type: "header" | "item"; title: string; description: string | null; durationSeconds: number; leaderName: string | null; song: { id: string; title: string; artist: string | null; tone: string | null; bpm: number | null } | null }[];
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
  findPreview(organizationId: string, eventId: string): Promise<EventPreviewRecord | null>;
  findTeams(organizationId: string, eventId: string): Promise<EventTeamsRecord | null>;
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
