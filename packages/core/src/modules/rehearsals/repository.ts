import type { ClockPort } from "../../shared/clock";
import type { z } from "zod";
import type { AttendanceRecord, AttendanceRepositoryPort } from "./ports";
import type { attendanceSchema } from "./schemas";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export function createInMemoryAttendanceRepository(clock: ClockPort): AttendanceRepositoryPort {
  const rows: Mutable<AttendanceRecord>[] = [];
  let sequence = 0;
  return {
    async list(organizationId, eventId) {
      return rows
        .filter((row) => row.organizationId === organizationId && row.eventId === eventId)
        .map((row) => ({ ...row }));
    },
    async save(organizationId, eventId, input: z.infer<typeof attendanceSchema>, markedByUserId) {
      const existing = rows.find(
        (row) => row.organizationId === organizationId && row.eventId === eventId && row.personId === input.personId,
      );
      if (existing) {
        Object.assign(existing, { status: input.status, markedByUserId, markedAt: clock.now() });
        return { ...existing };
      }
      const record: AttendanceRecord = {
        id: `attendance-${++sequence}`,
        organizationId,
        eventId,
        personId: input.personId,
        status: input.status,
        markedByUserId,
        markedAt: clock.now(),
      };
      rows.push(record);
      return { ...record };
    },
  };
}
