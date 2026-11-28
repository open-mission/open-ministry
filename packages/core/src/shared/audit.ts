export interface AuditEvent {
  readonly action: string;
  readonly actorUserId: string;
  readonly actorEmail: string | null;
  readonly targetType: string;
  readonly targetId: string;
  readonly summary: string;
  readonly organizationId?: string;
  readonly metadata?: Record<string, unknown>;
  readonly occurredAt?: Date;
}

export interface AuditPort {
  record(event: AuditEvent): Promise<void>;
}

export const collectAuditEvents = (): { port: AuditPort; events: AuditEvent[] } => {
  const events: AuditEvent[] = [];
  return {
    events,
    port: {
      async record(event) {
        events.push(event);
      },
    },
  };
};
