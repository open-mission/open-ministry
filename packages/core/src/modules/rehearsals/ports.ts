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

export type RehearsalAlertChannel = "in_app" | "push" | "whatsapp" | "email";

export interface RehearsalAlertRuleRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly departmentId: string;
  readonly label: string;
  readonly triggerType: "offset_minutes" | "day_of_at_time";
  readonly offsetMinutes: number | null;
  readonly timeOfDay: string | null;
  readonly channels: readonly RehearsalAlertChannel[];
  readonly enabled: boolean;
  readonly sortOrder: number;
}

export interface RehearsalAlertRuleInput {
  readonly id?: string | null;
  readonly label: string;
  readonly triggerType: "offset_minutes" | "day_of_at_time";
  readonly offsetMinutes?: number | null;
  readonly timeOfDay?: string | null;
  readonly channels: readonly RehearsalAlertChannel[];
  readonly enabled?: boolean;
}

export interface RehearsalAlertsPort {
  listRules(organizationId: string, departmentId: string): Promise<readonly RehearsalAlertRuleRecord[]>;
  saveRules(
    organizationId: string,
    departmentId: string,
    rules: readonly RehearsalAlertRuleInput[],
  ): Promise<readonly RehearsalAlertRuleRecord[]>;
  resetRules(organizationId: string, departmentId: string): Promise<readonly RehearsalAlertRuleRecord[]>;
}
