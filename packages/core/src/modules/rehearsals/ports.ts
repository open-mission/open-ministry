import type { z } from "zod";
import type { attendanceSchema } from "./schemas";

export interface AttendanceRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly eventId: string;
  readonly personId: string;
  readonly status: "present" | "absent" | "pending";
  readonly markedByUserId: string | null;
  readonly markedAt: Date;
}

export interface AttendanceRepositoryPort {
  list(organizationId: string, eventId: string): Promise<readonly AttendanceRecord[]>;
  save(organizationId: string, eventId: string, input: z.infer<typeof attendanceSchema>, markedByUserId: string): Promise<AttendanceRecord>;
}
