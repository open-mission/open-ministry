import "server-only";

import {
  requireOrganizationId,
  requireScope,
  type ActorContext,
  type CalendarBundle,
  type CalendarRangeInput,
  type CalendarRepositoryPort,
} from "@openministry/core";
import { getCalendarBundle } from "@/features/events/services/calendar-data";

/**
 * Reaproveita a montagem da agenda já usada pela tela (eventos, escalas,
 * indisponibilidades e aniversários) para o contrato v1.
 */
export function createAppCalendarAdapter(): CalendarRepositoryPort {
  return {
    async getBundle(
      actor: ActorContext,
      range?: CalendarRangeInput,
    ): Promise<CalendarBundle> {
      requireScope(actor, "agenda:read");
      const organizationId = requireOrganizationId(actor);
      return getCalendarBundle(
        {
          organizationId,
          userId: actor.userId,
          name: actor.email ?? "Membro",
          email: actor.email ?? "",
          image: null,
          birthday: null,
          isAdmin: actor.role === "owner" || actor.role === "admin",
        },
        range,
      );
    },
  };
}