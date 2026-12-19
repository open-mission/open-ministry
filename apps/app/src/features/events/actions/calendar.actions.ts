"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import type {
  CalendarItem,
  CalendarPreferences,
} from "@/lib/calendar";
import { requireOrganizationContext } from "@/lib/organizations";
import { requirePermission } from "@/lib/permissions/service";
import { getCalendarBundle } from "../services/calendar-data";

export async function getCalendarDataAction(): Promise<{
  items: CalendarItem[];
  preferences: CalendarPreferences;
  canViewTeamAvailability: boolean;
}> {
  const context = await requireOrganizationContext();
  if (!context) {
    return {
      items: [],
      preferences: { weekStartsOn: 0, timezone: "America/Sao_Paulo" },
      canViewTeamAvailability: false,
    };
  }

  await requirePermission("agenda", "read");

  return getCalendarBundle({
    organizationId: context.organization.id,
    userId: context.session.user.id,
    name: context.session.user.name,
    email: context.session.user.email,
    image: context.session.user.image ?? null,
    birthday: context.session.user.birthday ?? null,
    isAdmin: context.isAdmin,
  });
}

export async function saveCalendarPreferencesAction(payload: {
  weekStartsOn: number;
  timezone: string;
}): Promise<{ ok: boolean; error?: string }> {
  const context = await requireOrganizationContext();
  if (!context) {
    return { ok: false, error: "Sua sessão expirou." };
  }

  const weekStartsOn = payload.weekStartsOn === 1 ? 1 : 0;
  const timezone = payload.timezone?.trim() || "America/Sao_Paulo";

  try {
    await db
      .update(schema.user)
      .set({
        weekStartsOn,
        timezone,
      })
      .where(eq(schema.user.id, context.session.user.id));

    revalidatePath("/calendar");
    revalidatePath("/settings");
    revalidatePath("/");

    return { ok: true };
  } catch (error) {
    console.error("Erro ao salvar preferências de calendário:", error);
    return {
      ok: false,
      error: "Não foi possível salvar as preferências do calendário.",
    };
  }
}
