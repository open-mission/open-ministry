import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { validationError, type AttendanceRecord, type AttendanceRepositoryPort } from "@openministry/core";

export function createDrizzleAttendanceRepository(): AttendanceRepositoryPort {
  async function ownedEvent(organizationId: string, eventId: string) {
    const rows = await db
      .select()
      .from(schema.event)
      .where(
        and(
          eq(schema.event.organizationId, organizationId),
          eq(schema.event.id, eventId),
          eq(schema.event.kind, "rehearsal"),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  return {
    async list(organizationId, eventId) {
      if (!(await ownedEvent(organizationId, eventId))) return [];
      const rows = await db
        .select()
        .from(schema.rehearsalAttendance)
        .where(
          and(
            eq(schema.rehearsalAttendance.organizationId, organizationId),
            eq(schema.rehearsalAttendance.eventId, eventId),
          ),
        );
      return rows.map(
        (row): AttendanceRecord => ({
          id: row.id,
          organizationId: row.organizationId,
          eventId: row.eventId,
          personId: row.personId,
          status: row.status as AttendanceRecord["status"],
          markedByUserId: row.markedByUserId,
          markedAt: row.markedAt,
        }),
      );
    },
    async save(organizationId, eventId, input, markedByUserId) {
      if (!(await ownedEvent(organizationId, eventId))) throw new Error("Rehearsal not found.");
      const person = await db
        .select({ id: schema.person.id })
        .from(schema.person)
        .where(and(eq(schema.person.organizationId, organizationId), eq(schema.person.id, input.personId)))
        .limit(1);
      if (!person[0]) throw validationError("Person does not belong to the active organization.");
      const id = crypto.randomUUID();
      await db
        .insert(schema.rehearsalAttendance)
        .values({
          id,
          organizationId,
          eventId,
          personId: input.personId,
          status: input.status,
          markedByUserId,
        })
        .onConflictDoUpdate({
          target: [
            schema.rehearsalAttendance.organizationId,
            schema.rehearsalAttendance.eventId,
            schema.rehearsalAttendance.personId,
          ],
          set: { status: input.status, markedByUserId, markedAt: new Date() },
        });
      return {
        id,
        organizationId,
        eventId,
        personId: input.personId,
        status: input.status,
        markedByUserId,
        markedAt: new Date(),
      };
    },
  };
}
