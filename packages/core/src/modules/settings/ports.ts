import type {
  CalendarFeedRecord,
  CalendarFeedToken,
  CalendarPreferenceInput,
  NotificationPreferenceInput,
  NotificationPreferencePatch,
  PasskeyRecord,
  PermissionSettingsView,
  SessionRecord,
  WhatsAppIntegrationView,
} from "./schemas";

export interface SettingsRepositoryPort {
  getNotificationPreferences(userId: string): Promise<NotificationPreferenceInput>;
  setNotificationPreferences(
    userId: string,
    patch: NotificationPreferencePatch,
  ): Promise<NotificationPreferenceInput>;

  getCalendarPreferences(userId: string): Promise<CalendarPreferenceInput>;
  setCalendarPreferences(
    userId: string,
    input: CalendarPreferenceInput,
  ): Promise<CalendarPreferenceInput>;
  listCalendarFeeds(organizationId: string, personId: string): Promise<CalendarFeedRecord[]>;
  createCalendarFeed(input: {
    organizationId: string;
    personId: string;
    userId: string;
    label: string | null;
    includeServices?: boolean;
    includeRehearsals?: boolean;
    includeDepartmentEvents?: boolean;
    includeAssignments?: boolean;
  }): Promise<CalendarFeedToken>;
  /** Renomeia e/ou rotaciona o token (devolvido uma única vez). */
  updateCalendarFeed(input: {
    organizationId: string;
    personId: string;
    feedId: string;
    label?: string | null;
    rotate?: boolean;
    includeServices?: boolean;
    includeRehearsals?: boolean;
    includeDepartmentEvents?: boolean;
    includeAssignments?: boolean;
  }): Promise<CalendarFeedToken | null>;
  deleteCalendarFeed(input: {
    organizationId: string;
    personId: string;
    feedId: string;
  }): Promise<boolean>;

  listSessions(userId: string, currentSessionId: string | null): Promise<SessionRecord[]>;
  deleteSession(input: {
    userId: string;
    sessionId: string;
    currentSessionId: string | null;
  }): Promise<"deleted" | "not_found" | "current">;

  listPasskeys(userId: string): Promise<PasskeyRecord[]>;
  deletePasskey(userId: string, passkeyId: string): Promise<boolean>;

  getWhatsAppIntegration(organizationId: string): Promise<WhatsAppIntegrationView>;
  getPermissionSettings(organizationId: string): Promise<PermissionSettingsView>;
}