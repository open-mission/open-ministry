import "server-only";

import type { WhatsappLogsPort } from "@openministry/core";

import { listEvolutionMessageLogs } from "@/lib/notification-service";

export function createDrizzleWhatsappLogsPort(): WhatsappLogsPort {
  return {
    async list(organizationId, filter) {
      return listEvolutionMessageLogs(organizationId, {
        limit: filter.limit,
        offset: filter.offset,
        status: filter.status,
        type: filter.type,
        search: filter.search,
        batchId: filter.batchId,
        departmentIds: filter.departmentIds ? [...filter.departmentIds] : undefined,
      });
    },
  };
}
