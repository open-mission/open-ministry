import { randomUUID } from "node:crypto";

import type { ClockPort } from "../../shared/clock";
import type { SettingsRepositoryPort } from "./ports";
import type { CalendarFeedRecord, CalendarPreferenceInput } from "./schemas";

/**
 * Adaptador em memória para testes de contrato e uso local. Não persiste nada
 * entre reinícios e não conhece sessões/passkeys reais (retorna listas vazias).
 */
export function createInMemorySettingsRepository(clock: ClockPort): SettingsRepositoryPort {
  const notifications = new Map<string, { email: boolean; whatsapp: boolean }>();
  const calendarPreferences = new Map<string, CalendarPreferenceInput>();
  const feeds = new Map<
    string,
    CalendarFeedRecord & { organizationId: string; personId: string }
  >();

  return {
    async getNotificationPreferences(userId) {
      const stored = notifications.get(userId) ?? { email: true, whatsapp: true };
      return {
        ...stored,
        push: { isSubscribed: false, subscriptions: 0, publicKey: "", configured: false },
      };
    },
    async setNotificationPreferences(userId, patch) {
      const current = notifications.get(userId) ?? { email: true, whatsapp: true };
      const next = { ...current, ...patch };
      notifications.set(userId, next);
      return {
        ...next,
        push: { isSubscribed: false, subscriptions: 0, publicKey: "", configured: false },
      };
    },
    async getCalendarPreferences(userId) {
      return calendarPreferences.get(userId) ?? { weekStartsOn: 0, timezone: "America/Sao_Paulo" };
    },
    async setCalendarPreferences(userId, input) {
      const next = {
        weekStartsOn: input.weekStartsOn === 1 ? 1 : 0,
        timezone: input.timezone.trim() || "America/Sao_Paulo",
      };
      calendarPreferences.set(userId, next);
      return next;
    },
    async listCalendarFeeds(organizationId, personId) {
      return [...feeds.values()]
        .filter((feed) => feed.organizationId === organizationId && feed.personId === personId)
        .map(({ organizationId: _o, personId: _p, ...feed }) => feed);
    },
    async createCalendarFeed({
      organizationId,
      personId,
      label,
      includeServices,
      includeRehearsals,
      includeDepartmentEvents,
      includeAssignments,
    }) {
      const token = randomUUID();
      const feed: CalendarFeedRecord & { organizationId: string; personId: string } = {
        id: randomUUID(),
        label,
        includeServices: includeServices ?? true,
        includeRehearsals: includeRehearsals ?? true,
        includeDepartmentEvents: includeDepartmentEvents ?? true,
        includeAssignments: includeAssignments ?? true,
        lastUsedAt: null,
        createdAt: clock.now().toISOString(),
        organizationId,
        personId,
      };
      feeds.set(feed.id, feed);
      const { organizationId: _o, personId: _p, ...view } = feed;
      return { feed: view, token, url: `https://app.test/api/v1/calendar/feed/${token}` };
    },
    async updateCalendarFeed({
      organizationId,
      personId,
      feedId,
      label,
      rotate,
      includeServices,
      includeRehearsals,
      includeDepartmentEvents,
      includeAssignments,
    }) {
      const feed = feeds.get(feedId);
      if (!feed || feed.organizationId !== organizationId || feed.personId !== personId) return null;
      if (label !== undefined) feed.label = label;
      if (includeServices !== undefined) feed.includeServices = includeServices;
      if (includeRehearsals !== undefined) feed.includeRehearsals = includeRehearsals;
      if (includeDepartmentEvents !== undefined) feed.includeDepartmentEvents = includeDepartmentEvents;
      if (includeAssignments !== undefined) feed.includeAssignments = includeAssignments;
      const token = rotate ? randomUUID() : null;
      feeds.set(feedId, feed);
      const { organizationId: _o, personId: _p, ...view } = feed;
      return {
        feed: view,
        // Sem rotação o token anterior não pode ser recuperado; devolvemos vazio.
        token: token ?? "",
        url: token ? `https://app.test/api/v1/calendar/feed/${token}` : "",
      };
    },
    async deleteCalendarFeed({ organizationId, personId, feedId }) {
      const feed = feeds.get(feedId);
      if (!feed || feed.organizationId !== organizationId || feed.personId !== personId) return false;
      feeds.delete(feedId);
      return true;
    },
    async listSessions(_userId, currentSessionId) {
      if (!currentSessionId) return [];
      return [
        {
          id: currentSessionId,
          userAgent: "test",
          ipAddress: null,
          createdAt: clock.now().toISOString(),
          isCurrent: true,
        },
      ];
    },
    async deleteSession({ userId: _userId, sessionId, currentSessionId }) {
      if (sessionId === currentSessionId) return "current";
      return "not_found";
    },
    async listPasskeys() {
      return [];
    },
    async deletePasskey() {
      return false;
    },
    async getWhatsAppIntegration() {
      return {
        state: "ready",
        connectionStatus: null,
        connectedPhone: null,
        connectedProfileName: null,
        providerConfigured: false,
        instanceNameMasked: null,
        lastError: null,
        isActive: true,
      };
    },
    async getPermissionSettings() {
      return { modules: [], policy: {} };
    },
  };
}