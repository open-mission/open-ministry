import "server-only";

import {
  and,
  eq,
} from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  systemClock,
  type ClockPort,
  type CommunicationRepositoryPort,
  type NotificationRecord,
} from "@openministry/core";

import {
  DELIVERY_LOG_JOB_TYPE,
  selectNotifications,
  toNotification,
  type JobRow,
} from "./wave5-communication-helpers";

import { createNotificationMethods } from "./wave5-communication-notifications";
import { createDeliveryLogMethods } from "./wave5-communication-logs";

export function createDrizzleCommunicationRepository(
  clock: ClockPort = systemClock,
): CommunicationRepositoryPort {
  async function findNotification(
    organizationId: string,
    notificationId: string,
    recipientUserId: string,
  ): Promise<NotificationRecord | null> {
    const rows = await selectNotifications(
      organizationId,
      and(
        eq(schema.notification.organizationId, organizationId),
        eq(schema.notification.id, notificationId),
        eq(schema.notification.userId, recipientUserId),
      ),
    ).limit(1);
    return rows[0] ? toNotification(rows[0]) : null;
  }

  async function findDeliveryRow(
    organizationId: string,
    deliveryId: string,
  ): Promise<JobRow | null> {
    const rows = await db
      .select()
      .from(schema.backgroundJob)
      .where(
        and(
          eq(schema.backgroundJob.organizationId, organizationId),
          eq(schema.backgroundJob.id, deliveryId),
          eq(schema.backgroundJob.type, DELIVERY_LOG_JOB_TYPE),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  return {
    ...createNotificationMethods(clock, findNotification),
    ...createDeliveryLogMethods(clock, findDeliveryRow),
  };
}
