import type { ClockPort } from "../../shared/clock";
import type { z } from "zod";
import type {
  AttendanceRecord,
  AttendanceRepositoryPort,
  RehearsalAlertRuleInput,
  RehearsalAlertRuleRecord,
  RehearsalAlertsPort,
} from "./ports";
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

export function createInMemoryRehearsalAlertsRepository(): RehearsalAlertsPort {
  const byDepartment = new Map<string, RehearsalAlertRuleRecord[]>();
  let sequence = 0;

  const key = (organizationId: string, departmentId: string) => `${organizationId}:${departmentId}`;
  const defaults = (organizationId: string, departmentId: string): RehearsalAlertRuleRecord[] => [
    {
      id: `alert-${++sequence}`,
      organizationId,
      departmentId,
      label: "1 dia antes",
      triggerType: "offset_minutes",
      offsetMinutes: 24 * 60,
      timeOfDay: null,
      channels: ["in_app", "push"],
      enabled: true,
      sortOrder: 0,
    },
  ];

  return {
    async listRules(organizationId, departmentId) {
      const k = key(organizationId, departmentId);
      if (!byDepartment.has(k)) byDepartment.set(k, defaults(organizationId, departmentId));
      return byDepartment.get(k)!.map((r) => ({ ...r, channels: [...r.channels] }));
    },
    async saveRules(organizationId, departmentId, rules: readonly RehearsalAlertRuleInput[]) {
      const k = key(organizationId, departmentId);
      const next: RehearsalAlertRuleRecord[] = rules.map((rule, index) => ({
        id: rule.id ?? `alert-${++sequence}`,
        organizationId,
        departmentId,
        label: rule.label,
        triggerType: rule.triggerType,
        offsetMinutes: rule.triggerType === "offset_minutes" ? (rule.offsetMinutes ?? 0) : null,
        timeOfDay: rule.triggerType === "day_of_at_time" ? (rule.timeOfDay ?? null) : null,
        channels: [...rule.channels],
        enabled: rule.enabled ?? true,
        sortOrder: index,
      }));
      byDepartment.set(k, next);
      return next.map((r) => ({ ...r, channels: [...r.channels] }));
    },
    async resetRules(organizationId, departmentId) {
      const k = key(organizationId, departmentId);
      const next = defaults(organizationId, departmentId);
      byDepartment.set(k, next);
      return next.map((r) => ({ ...r, channels: [...r.channels] }));
    },
  };
}
