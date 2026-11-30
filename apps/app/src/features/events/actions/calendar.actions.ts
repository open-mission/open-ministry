"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import type {
  CalendarEventPreview,
  CalendarItem,
  CalendarPreferences,
} from "@/lib/calendar";
import { getEvent, scheduleProgress } from "@/lib/events";
import { requireOrganizationContext } from "@/lib/organizations";
import { personDisplayName } from "@/lib/person-format";
import { can, canAnyDepartment, requirePermission } from "@/lib/permissions/service";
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

export async function getCalendarEventPreviewAction(
  eventId: string,
): Promise<CalendarEventPreview | null> {
  if (!eventId?.trim()) return null;

  const context = await requireOrganizationContext();
  if (!context) return null;

  const event = await getEvent(context.organization.id, eventId);
  if (!event) return null;

  const departmentIds = event.departments.map((item) => item.departmentId);
  const isRehearsal = event.kind === "rehearsal";
  const hasAccess = isRehearsal
    ? await canAnyDepartment("rehearsals", "read", departmentIds)
    : await can("agenda", "read");

  if (!hasAccess) return null;

  const progress = scheduleProgress(event);
  const deptNameById = new Map(
    event.departments.map((item) => [item.departmentId, item.department.name]),
  );

  const rawAssignments = event.schedule?.assignments ?? [];
  const departmentCoverage: NonNullable<
    CalendarEventPreview["departmentCoverage"]
  > = event.departments.map((item) => {
    const deptId = item.departmentId;
    const configuredFunctions = event.functions?.filter(
      (fn) => fn.departmentId === deptId,
    );
    const total =
      configuredFunctions && configuredFunctions.length > 0
        ? configuredFunctions.length
        : item.department.functions.length;
    const deptAssignments = rawAssignments.filter(
      (assignment) => assignment.departmentId === deptId,
    );
    const assigned = new Set(
      deptAssignments.map((assignment) => assignment.functionId),
    ).size;

    return {
      departmentId: deptId,
      departmentName: item.department.name,
      assigned,
      total,
    };
  });

  const assignments = rawAssignments.map((assignment) => ({
    id: assignment.id,
    personName: assignment.person
      ? personDisplayName(assignment.person)
      : "Membro",
    functionName: assignment.function?.name ?? "Função",
    departmentId: assignment.departmentId,
    departmentName: deptNameById.get(assignment.departmentId) ?? "",
    isMine: Boolean(
      assignment.person?.userId &&
        assignment.person.userId === context.session.user.id,
    ),
  }));

  const seenSongs = new Set<string>();
  const songs: CalendarEventPreview["songs"] = [];

  const planItems = (event.planItems ?? []).map((item) => {
    const song = item.song
      ? {
          id: item.song.id,
          title: item.song.title,
          artist: item.song.artist ?? null,
          tone: item.song.tone ?? null,
          bpm: item.song.bpm ?? null,
        }
      : null;

    if (song && !seenSongs.has(song.id)) {
      seenSongs.add(song.id);
      songs.push(song);
    }

    const leaderName = item.person
      ? personDisplayName(item.person)
      : item.customResponsible?.trim() || null;

    return {
      id: item.id,
      order: item.order,
      type: item.type === "header" ? ("header" as const) : ("item" as const),
      title: item.title,
      description: item.description ?? null,
      durationSeconds: item.durationSeconds,
      leaderName,
      song,
    };
  });

  return {
    eventId: event.id,
    kind: event.kind,
    title: event.title,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt.toISOString(),
    location: event.location ?? null,
    description: event.description ?? null,
    href: `/events/${event.id}`,
    coverage: {
      assigned: progress.filledFunctions,
      total: progress.totalFunctions,
    },
    departmentCoverage,
    assignments,
    songs,
    planItems,
  };
}
