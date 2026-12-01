import {
  isOrganizationAdmin,
  requireNotImpersonating,
  requireOrganizationId,
  requireScope,
  type ActorContext,
} from "../../shared/actor";
import { forbiddenError, notFoundError, tenantRequiredError } from "../../shared/errors";
import type {
  CalendarFeedToken,
  CalendarPreferenceInput,
  NotificationPreferenceInput,
  NotificationPreferencePatch,
  PasskeyRecord,
  PermissionSettingsView,
  SessionRecord,
  WhatsAppIntegrationView,
} from "./schemas";
import type { SettingsRepositoryPort } from "./ports";

export interface SettingsDeps {
  readonly settings: SettingsRepositoryPort;
}

/** Rotas pessoais: escopo de leitura/escrita do próprio perfil. */
function requirePersonalRead(actor: ActorContext): void {
  requireScope(actor, "me:read");
}

function requirePersonalWrite(actor: ActorContext): void {
  requireScope(actor, "profile:write");
  requireNotImpersonating(actor);
}

/** Cardápio da igreja: só owner/admin enxergam permissões e a integração. */
function requireChurchAdmin(actor: ActorContext): string {
  requirePersonalRead(actor);
  const organizationId = requireOrganizationId(actor);
  if (!isOrganizationAdmin(actor)) {
    throw forbiddenError("Only church administrators can access this setting.");
  }
  return organizationId;
}

export async function getNotificationPreferences(
  deps: SettingsDeps,
  actor: ActorContext,
): Promise<NotificationPreferenceInput> {
  requirePersonalRead(actor);
  return deps.settings.getNotificationPreferences(actor.userId);
}

export async function updateNotificationPreferences(
  deps: SettingsDeps,
  actor: ActorContext,
  patch: NotificationPreferencePatch,
): Promise<NotificationPreferenceInput> {
  requirePersonalWrite(actor);
  return deps.settings.setNotificationPreferences(actor.userId, patch);
}

export async function getCalendarSettings(
  deps: SettingsDeps,
  actor: ActorContext,
): Promise<{ preferences: CalendarPreferenceInput; feeds: CalendarFeedToken["feed"][] }> {
  requirePersonalRead(actor);
  const organizationId = requireOrganizationId(actor);
  const personId = actor.personId;
  if (!personId) return { preferences: await deps.settings.getCalendarPreferences(actor.userId), feeds: [] };
  const [preferences, feeds] = await Promise.all([
    deps.settings.getCalendarPreferences(actor.userId),
    deps.settings.listCalendarFeeds(organizationId, personId),
  ]);
  return { preferences, feeds };
}

export async function updateCalendarPreferences(
  deps: SettingsDeps,
  actor: ActorContext,
  input: CalendarPreferenceInput,
): Promise<CalendarPreferenceInput> {
  requirePersonalWrite(actor);
  return deps.settings.setCalendarPreferences(actor.userId, input);
}

export async function createCalendarFeed(
  deps: SettingsDeps,
  actor: ActorContext,
  input: {
    label?: string;
    includeServices?: boolean;
    includeRehearsals?: boolean;
    includeDepartmentEvents?: boolean;
    includeAssignments?: boolean;
  },
): Promise<CalendarFeedToken> {
  requirePersonalWrite(actor);
  const organizationId = requireOrganizationId(actor);
  if (!actor.personId) {
    throw forbiddenError("Your account is not linked to a person in this church.");
  }
  return deps.settings.createCalendarFeed({
    organizationId,
    personId: actor.personId,
    userId: actor.userId,
    label: input.label ?? null,
    ...(input.includeServices !== undefined ? { includeServices: input.includeServices } : {}),
    ...(input.includeRehearsals !== undefined ? { includeRehearsals: input.includeRehearsals } : {}),
    ...(input.includeDepartmentEvents !== undefined
      ? { includeDepartmentEvents: input.includeDepartmentEvents }
      : {}),
    ...(input.includeAssignments !== undefined ? { includeAssignments: input.includeAssignments } : {}),
  });
}

export async function updateCalendarFeed(
  deps: SettingsDeps,
  actor: ActorContext,
  feedId: string,
  input: {
    label?: string | null;
    rotate?: boolean;
    includeServices?: boolean;
    includeRehearsals?: boolean;
    includeDepartmentEvents?: boolean;
    includeAssignments?: boolean;
  },
): Promise<CalendarFeedToken> {
  requirePersonalWrite(actor);
  const organizationId = requireOrganizationId(actor);
  if (!actor.personId) throw forbiddenError("Your account is not linked to a person in this church.");
  const updated = await deps.settings.updateCalendarFeed({
    organizationId,
    personId: actor.personId,
    feedId,
    ...(input.label !== undefined ? { label: input.label } : {}),
    ...(input.rotate ? { rotate: true } : {}),
    ...(input.includeServices !== undefined ? { includeServices: input.includeServices } : {}),
    ...(input.includeRehearsals !== undefined ? { includeRehearsals: input.includeRehearsals } : {}),
    ...(input.includeDepartmentEvents !== undefined
      ? { includeDepartmentEvents: input.includeDepartmentEvents }
      : {}),
    ...(input.includeAssignments !== undefined ? { includeAssignments: input.includeAssignments } : {}),
  });
  if (!updated) throw notFoundError("Calendar feed");
  return updated;
}

export async function deleteCalendarFeed(
  deps: SettingsDeps,
  actor: ActorContext,
  feedId: string,
): Promise<void> {
  requirePersonalWrite(actor);
  const organizationId = requireOrganizationId(actor);
  if (!actor.personId) throw tenantRequiredError();
  const removed = await deps.settings.deleteCalendarFeed({
    organizationId,
    personId: actor.personId,
    feedId,
  });
  if (!removed) throw notFoundError("Calendar feed");
}

export async function listSessions(
  deps: SettingsDeps,
  actor: ActorContext,
): Promise<SessionRecord[]> {
  requirePersonalRead(actor);
  return deps.settings.listSessions(actor.userId, actor.sessionId ?? null);
}

export async function deleteSession(
  deps: SettingsDeps,
  actor: ActorContext,
  sessionId: string,
): Promise<void> {
  requirePersonalWrite(actor);
  const result = await deps.settings.deleteSession({
    userId: actor.userId,
    sessionId,
    currentSessionId: actor.sessionId ?? null,
  });
  if (result === "current") {
    throw forbiddenError("You cannot revoke the session you are using.");
  }
  if (result === "not_found") throw notFoundError("Session");
}

export async function listPasskeys(
  deps: SettingsDeps,
  actor: ActorContext,
): Promise<PasskeyRecord[]> {
  requirePersonalRead(actor);
  return deps.settings.listPasskeys(actor.userId);
}

export async function deletePasskey(
  deps: SettingsDeps,
  actor: ActorContext,
  passkeyId: string,
): Promise<void> {
  requirePersonalWrite(actor);
  const removed = await deps.settings.deletePasskey(actor.userId, passkeyId);
  if (!removed) throw notFoundError("Passkey");
}

export async function getWhatsAppIntegration(
  deps: SettingsDeps,
  actor: ActorContext,
): Promise<WhatsAppIntegrationView> {
  const organizationId = requireChurchAdmin(actor);
  return deps.settings.getWhatsAppIntegration(organizationId);
}

export async function getPermissionSettings(
  deps: SettingsDeps,
  actor: ActorContext,
): Promise<PermissionSettingsView> {
  const organizationId = requireChurchAdmin(actor);
  return deps.settings.getPermissionSettings(organizationId);
}