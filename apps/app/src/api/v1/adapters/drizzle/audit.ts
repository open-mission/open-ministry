import "server-only";

import { db } from "@/db";
import * as schema from "@/db/schema";
import type { AuditEvent, AuditPort, ClockPort } from "@openministry/core";

export function createDrizzleAuditPort(clock: ClockPort): AuditPort {
  return {
    async record(event: AuditEvent) {
      await db.insert(schema.platformAuditLog).values({
        id: crypto.randomUUID(),
        actorUserId: event.actorUserId,
        actorEmail: event.actorEmail,
        action: event.action,
        targetType: event.targetType,
        targetId: event.targetId,
        summary: event.summary,
        metadataJson: {
          ...(event.metadata ?? {}),
          ...(event.organizationId ? { organizationId: event.organizationId } : {}),
        },
        createdAt: event.occurredAt ?? clock.now(),
      });
    },
  };
}
