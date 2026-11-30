import "server-only";

import type {
  RehearsalAlertChannel,
  RehearsalAlertRuleRecord,
  RehearsalAlertsPort,
} from "@openministry/core";

import {
  getOrSeedDepartmentAlertRules,
  resetDepartmentAlertRules,
  saveDepartmentAlertRules,
  type DepartmentRehearsalAlertRow,
} from "@/features/rehearsals/services/rehearsals-service";

const VALID_CHANNELS = new Set<RehearsalAlertChannel>([
  "in_app",
  "push",
  "whatsapp",
  "email",
]);

function toAlertRuleRecord(row: DepartmentRehearsalAlertRow): RehearsalAlertRuleRecord {
  return {
    id: row.id,
    organizationId: row.organizationId,
    departmentId: row.departmentId,
    label: row.label,
    triggerType: row.triggerType,
    offsetMinutes: row.offsetMinutes,
    timeOfDay: row.timeOfDay,
    channels: row.channels.filter((ch): ch is RehearsalAlertChannel =>
      VALID_CHANNELS.has(ch as RehearsalAlertChannel),
    ),
    enabled: row.enabled,
    sortOrder: row.sortOrder,
  };
}

export function createDrizzleRehearsalAlertsPort(): RehearsalAlertsPort {
  return {
    async listRules(organizationId, departmentId) {
      const rows = await getOrSeedDepartmentAlertRules(organizationId, departmentId);
      return rows.map(toAlertRuleRecord);
    },
    async saveRules(organizationId, departmentId, rules) {
      const rows = await saveDepartmentAlertRules(organizationId, departmentId, rules);
      return rows.map(toAlertRuleRecord);
    },
    async resetRules(organizationId, departmentId) {
      const rows = await resetDepartmentAlertRules(organizationId, departmentId);
      return rows.map(toAlertRuleRecord);
    },
  };
}
