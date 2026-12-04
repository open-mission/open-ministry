import type { PlanItemInput } from "./schemas";

export interface PlanItemRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly eventId: string;
  readonly sectionId: string | null;
  readonly type: "header" | "item";
  readonly title: string;
  readonly description: string | null;
  readonly passage: string | null;
  readonly passageNote: string | null;
  readonly durationSeconds: number;
  readonly order: number;
  readonly personId: string | null;
  readonly customResponsible: string | null;
  readonly songId: string | null;
}

export interface PlanTemplateRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly name: string;
  readonly items: readonly PlanItemInput[];
}

export interface PublicPlan {
  readonly organizationName: string;
  readonly event: {
    title: string;
    description: string | null;
    location: string | null;
    startsAt: Date;
    endsAt: Date;
    allowPdf: boolean;
  };
  readonly items: readonly {
    title: string;
    description: string | null;
    type: "header" | "item";
    durationSeconds: number;
    startTime: string;
    responsible: string | null;
    songTitle: string | null;
    songKey: string | null;
  }[];
}

/** Injected by the host (QStash/Upstream jobs); core never imports a queue SDK. */
export interface JobPort {
  enqueuePlanPdf(input: { eventId: string; organizationId: string }): Promise<{ jobId: string }>;
}

export interface PlanPdfDocument {
  readonly stream: ReadableStream<Uint8Array> | Uint8Array;
  readonly filename: string;
}

export interface PlanPdfPort {
  renderForEvent(organizationId: string, eventId: string): Promise<PlanPdfDocument | null>;
  renderForShareToken(token: string, now: Date): Promise<PlanPdfDocument | null>;
}

export interface PlanRepositoryPort {
  listItems(organizationId: string, eventId: string): Promise<readonly PlanItemRecord[]>;
  findItem(organizationId: string, itemId: string): Promise<PlanItemRecord | null>;
  createItem(organizationId: string, eventId: string, input: PlanItemInput): Promise<PlanItemRecord>;
  updateItem(organizationId: string, itemId: string, patch: Partial<PlanItemInput>): Promise<PlanItemRecord>;
  removeItem(organizationId: string, itemId: string): Promise<void>;
  reorder(organizationId: string, eventId: string, orderedIds: readonly string[]): Promise<void>;
  replaceAll(organizationId: string, eventId: string, items: readonly PlanItemInput[]): Promise<void>;
  listTemplates(organizationId: string): Promise<readonly PlanTemplateRecord[]>;
  saveTemplate(organizationId: string, name: string, items: readonly PlanItemInput[]): Promise<PlanTemplateRecord>;
  removeTemplate(organizationId: string, templateId: string): Promise<void>;
  setShare(
    organizationId: string,
    eventId: string,
    input: { enabled: boolean; allowPdf: boolean; regenerate: boolean; token: string | null; updatedAt: Date | null },
  ): Promise<{ token: string | null; enabled: boolean; allowPdf: boolean }>;
  findPublicPlan(token: string, now: Date): Promise<PublicPlan | null>;
}
