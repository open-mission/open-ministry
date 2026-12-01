import "server-only";

import { randomUUID } from "node:crypto";

import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { getAppBaseUrl } from "@/lib/app-url";
import { loadOrganizationPolicy } from "@/lib/permissions/service";
import {
  countUserPushSubscriptions,
  getEffectivePushConfig,
} from "@/lib/push-notifications";
import type {
  CalendarFeedRecord,
  CalendarPreferenceInput,
  NotificationPreferenceInput,
  PasskeyRecord,
  PermissionSettingsView,
  SessionRecord,
  SettingsRepositoryPort,
  WhatsAppIntegrationView,
} from "@openministry/core";
import { MODULE_KEYS } from "@/lib/permissions/catalog";
import {
  buildCalendarFeedUrls,
} from "@/features/calendar/lib/feed-url";
import { generateFeedToken, hashFeedToken } from "@/features/calendar/lib/feed-token";

function toIso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

/** Esconde o final do nome da instância para não expor o identificador completo. */
function maskInstanceName(name: string | null): string | null {
  if (!name) return null;
  if (name.length <= 10) return `${name.slice(0, 2)}••••`;
  return `${name.slice(0, name.length - 6)}••••${name.slice(-2)}`;
}

export function createDrizzleSettingsRepository(): SettingsRepositoryPort {
  return {
    async getNotificationPreferences(userId) {
      const [pref, subscriptions, pushConfig] = await Promise.all([
        db.query.userApiPreference.findFirst({
          where: eq(schema.userApiPreference.userId, userId),
        }),
        countUserPushSubscriptions(userId),
        getEffectivePushConfig(),
      ]);
      return {
        email: pref?.emailNotifications ?? true,
        whatsapp: pref?.whatsappNotifications ?? true,
        push: {
          isSubscribed: subscriptions > 0,
          subscriptions,
          publicKey: pushConfig.publicKey,
          configured: pushConfig.isEnabled,
        },
      } satisfies NotificationPreferenceInput;
    },

    async setNotificationPreferences(userId, patch) {
      const existing = await db.query.userApiPreference.findFirst({
        where: eq(schema.userApiPreference.userId, userId),
      });
      const values = {
        userId,
        emailNotifications: patch.email ?? existing?.emailNotifications ?? true,
        whatsappNotifications: patch.whatsapp ?? existing?.whatsappNotifications ?? true,
        updatedAt: new Date(),
      };
      if (existing) {
        await db
          .update(schema.userApiPreference)
          .set(values)
          .where(eq(schema.userApiPreference.userId, userId));
      } else {
        await db.insert(schema.userApiPreference).values(values);
      }
      const subscriptions = await countUserPushSubscriptions(userId);
      const pushConfig = await getEffectivePushConfig();
      return {
        email: values.emailNotifications,
        whatsapp: values.whatsappNotifications,
        push: {
          isSubscribed: subscriptions > 0,
          subscriptions,
          publicKey: pushConfig.publicKey,
          configured: pushConfig.isEnabled,
        },
      } satisfies NotificationPreferenceInput;
    },

    async getCalendarPreferences(userId): Promise<CalendarPreferenceInput> {
      const row = await db.query.user.findFirst({
        where: eq(schema.user.id, userId),
        columns: { weekStartsOn: true, timezone: true },
      });
      return {
        weekStartsOn: row?.weekStartsOn ?? 0,
        timezone: row?.timezone ?? "America/Sao_Paulo",
      };
    },

    async setCalendarPreferences(userId, input): Promise<CalendarPreferenceInput> {
      const weekStartsOn = input.weekStartsOn === 1 ? 1 : 0;
      const timezone = input.timezone.trim() || "America/Sao_Paulo";
      await db
        .update(schema.user)
        .set({ weekStartsOn, timezone, updatedAt: new Date() })
        .where(eq(schema.user.id, userId));
      return { weekStartsOn, timezone };
    },

    async listCalendarFeeds(organizationId, personId): Promise<CalendarFeedRecord[]> {
      const rows = await db.query.calendarFeed.findMany({
        where: and(
          eq(schema.calendarFeed.organizationId, organizationId),
          eq(schema.calendarFeed.personId, personId),
          isNull(schema.calendarFeed.revokedAt),
        ),
        orderBy: (table, { desc }) => [desc(table.createdAt)],
      });
      return rows.map((row) => ({
        id: row.id,
        label: row.label,
        includeServices: row.includeServices,
        includeRehearsals: row.includeRehearsals,
        includeDepartmentEvents: row.includeDepartmentEvents,
        includeAssignments: row.includeAssignments,
        lastUsedAt: toIso(row.lastUsedAt),
        createdAt: row.createdAt.toISOString(),
      }));
    },

    async createCalendarFeed({
      organizationId,
      personId,
      userId,
      label,
      includeServices,
      includeRehearsals,
      includeDepartmentEvents,
      includeAssignments,
    }) {
      const token = generateFeedToken();
      const createdAt = new Date();
      const [row] = await db
        .insert(schema.calendarFeed)
        .values({
          id: randomUUID(),
          organizationId,
          personId,
          tokenHash: hashFeedToken(token),
          label,
          ...(includeServices !== undefined ? { includeServices } : {}),
          ...(includeRehearsals !== undefined ? { includeRehearsals } : {}),
          ...(includeDepartmentEvents !== undefined ? { includeDepartmentEvents } : {}),
          ...(includeAssignments !== undefined ? { includeAssignments } : {}),
          createdByUserId: userId,
        })
        .returning();
      const urls = buildCalendarFeedUrls(token, getAppBaseUrl());
      return {
        feed: {
          id: row.id,
          label: row.label,
          includeServices: row.includeServices,
          includeRehearsals: row.includeRehearsals,
          includeDepartmentEvents: row.includeDepartmentEvents,
          includeAssignments: row.includeAssignments,
          lastUsedAt: null,
          createdAt: createdAt.toISOString(),
        },
        token,
        url: urls.url,
      };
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
      const existing = await db.query.calendarFeed.findFirst({
        where: and(
          eq(schema.calendarFeed.id, feedId),
          eq(schema.calendarFeed.organizationId, organizationId),
          eq(schema.calendarFeed.personId, personId),
        ),
      });
      if (!existing) return null;
      const token = rotate ? generateFeedToken() : null;
      const [row] = await db
        .update(schema.calendarFeed)
        .set({
          ...(label !== undefined ? { label } : {}),
          ...(includeServices !== undefined ? { includeServices } : {}),
          ...(includeRehearsals !== undefined ? { includeRehearsals } : {}),
          ...(includeDepartmentEvents !== undefined ? { includeDepartmentEvents } : {}),
          ...(includeAssignments !== undefined ? { includeAssignments } : {}),
          ...(token ? { tokenHash: hashFeedToken(token) } : {}),
          updatedAt: new Date(),
        })
        .where(eq(schema.calendarFeed.id, feedId))
        .returning();
      const urls = token ? buildCalendarFeedUrls(token, getAppBaseUrl()) : null;
      return {
        feed: {
          id: row.id,
          label: row.label,
          includeServices: row.includeServices,
          includeRehearsals: row.includeRehearsals,
          includeDepartmentEvents: row.includeDepartmentEvents,
          includeAssignments: row.includeAssignments,
          lastUsedAt: toIso(row.lastUsedAt),
          createdAt: row.createdAt.toISOString(),
        },
        token: token ?? "",
        url: urls?.url ?? "",
      };
    },

    async deleteCalendarFeed({ organizationId, personId, feedId }) {
      const result = await db
        .delete(schema.calendarFeed)
        .where(
          and(
            eq(schema.calendarFeed.id, feedId),
            eq(schema.calendarFeed.organizationId, organizationId),
            eq(schema.calendarFeed.personId, personId),
          ),
        )
        .returning({ id: schema.calendarFeed.id });
      return result.length > 0;
    },

    async listSessions(userId, currentSessionId): Promise<SessionRecord[]> {
      const rows = await db.query.session.findMany({
        where: eq(schema.session.userId, userId),
        orderBy: (table, { desc }) => [desc(table.createdAt)],
      });
      return rows.map((row) => ({
        id: row.id,
        userAgent: row.userAgent,
        ipAddress: row.ipAddress,
        createdAt: row.createdAt.toISOString(),
        isCurrent: currentSessionId !== null && row.id === currentSessionId,
      }));
    },

    async deleteSession({ userId, sessionId, currentSessionId }) {
      if (sessionId === currentSessionId) return "current";
      const result = await db
        .delete(schema.session)
        .where(and(eq(schema.session.id, sessionId), eq(schema.session.userId, userId)))
        .returning({ id: schema.session.id });
      return result.length > 0 ? "deleted" : "not_found";
    },

    async listPasskeys(userId): Promise<PasskeyRecord[]> {
      const rows = await db.query.passkey.findMany({
        where: eq(schema.passkey.userId, userId),
        orderBy: (table, { desc }) => [desc(table.createdAt)],
      });
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        deviceType: row.deviceType,
        backedUp: row.backedUp,
        createdAt: toIso(row.createdAt),
      }));
    },

    async deletePasskey(userId, passkeyId) {
      const result = await db
        .delete(schema.passkey)
        .where(and(eq(schema.passkey.id, passkeyId), eq(schema.passkey.userId, userId)))
        .returning({ id: schema.passkey.id });
      return result.length > 0;
    },

    async getWhatsAppIntegration(organizationId): Promise<WhatsAppIntegrationView> {
      const channel = await db.query.organizationNotificationChannel.findFirst({
        where: and(
          eq(schema.organizationNotificationChannel.organizationId, organizationId),
          eq(schema.organizationNotificationChannel.channel, "evolution_whatsapp"),
        ),
      });
      const providerConfigured = Boolean(
        await db.query.platformIntegrationConfig.findFirst({
          where: eq(schema.platformIntegrationConfig.provider, "evolution_whatsapp"),
          columns: { isEnabled: true },
        }),
      );
      if (!channel) {
        return {
          state: "ready",
          connectionStatus: null,
          connectedPhone: null,
          connectedProfileName: null,
          providerConfigured,
          instanceNameMasked: null,
          lastError: null,
          isActive: true,
        };
      }
      const state =
        channel.connectionStatus === "connected"
          ? "connected"
          : channel.instanceName
            ? "pairing"
            : "ready";
      return {
        state,
        connectionStatus: channel.connectionStatus,
        connectedPhone: channel.connectedPhone,
        connectedProfileName: channel.connectedProfileName,
        providerConfigured,
        instanceNameMasked: maskInstanceName(channel.instanceName),
        lastError: channel.lastError,
        isActive: channel.isActive,
      };
    },

    async getPermissionSettings(organizationId): Promise<PermissionSettingsView> {
      const [moduleRows, policy] = await Promise.all([
        db.query.organizationModule.findMany({
          where: eq(schema.organizationModule.organizationId, organizationId),
        }),
        loadOrganizationPolicy(organizationId),
      ]);
      const modules = MODULE_KEYS.map((key) => {
        const row = moduleRows.find((item) => item.moduleKey === key);
        return { moduleKey: key, enabled: row ? row.enabled : true };
      });
      return { modules, policy: policy as unknown as Record<string, unknown> };
    },
  };
}