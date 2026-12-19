import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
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
      const user = await db.query.user.findFirst({
        where: eq(schema.user.id, actor.userId),
        columns: { name: true, email: true, image: true, birthday: true },
      });
      return getCalendarBundle(
        {
          organizationId,
          userId: actor.userId,
          name: user?.name ?? actor.email ?? "Membro",
          email: user?.email ?? actor.email ?? "",
          image: user?.image ?? null,
          birthday: user?.birthday ?? null,
          isAdmin: actor.role === "owner" || actor.role === "admin",
        },
        range,
      );
    },
  };
}