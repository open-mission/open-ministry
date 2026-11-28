import "server-only";

import { and, desc, eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { decryptSecret, encryptSecret } from "@/lib/secret-crypto";
import type {
  ImpersonationTarget,
  PlatformAuditRecord,
  PlatformOrganization,
  PlatformRepositoryPort,
  WhatsappProviderInput,
} from "@openministry/core";

import { maskPlain, toChurchRole } from "../../helpers";

function mask(secret: string | null): string {
  if (!secret) return "••••";
  const plain = decryptSecret(secret) ?? secret;
  return plain.length <= 4 ? "••••" : `••••${plain.slice(-4)}`;
}

export function createDrizzlePlatformRepository(
  activeOrganizationId: string | null,
  actorUserId: string,
): PlatformRepositoryPort {
  return {
    async listOrganizations() {
      const organizations = await db.query.organization.findMany();
      const settings = await db.query.organizationPlatformSettings.findMany();
      const counts = await db.query.member.findMany({ columns: { organizationId: true } });
      return organizations.map(
        (organization): PlatformOrganization => ({
          id: organization.id,
          name: organization.name,
          slug: organization.slug,
          planId: settings.find((item) => item.organizationId === organization.id)?.planId ?? null,
          memberCount: counts.filter((item) => item.organizationId === organization.id).length,
          createdAt: organization.createdAt,
        }),
      );
    },
    async listPlans() {
      const plans = await db.query.platformPlan.findMany();
      return plans.map((plan) => ({
        id: plan.id,
        name: plan.name,
        features: plan.featuresJson as Record<string, unknown>,
      }));
    },
    async updateOrganizationPlan(input) {
      await db
        .insert(schema.organizationPlatformSettings)
        .values({
          organizationId: input.organizationId,
          planId: input.planId,
          featureOverrides: (input.featureOverrides ?? {}) as never,
          notes: input.notes ?? null,
          updatedByUserId: actorUserId,
        })
        .onConflictDoUpdate({
          target: schema.organizationPlatformSettings.organizationId,
          set: {
            planId: input.planId,
            ...(input.featureOverrides ? { featureOverrides: input.featureOverrides as never } : {}),
            ...(input.notes !== undefined ? { notes: input.notes } : {}),
            updatedByUserId: actorUserId,
            updatedAt: new Date(),
          },
        });
      const organization = await db.query.organization.findFirst({
        where: eq(schema.organization.id, input.organizationId),
      });
      if (!organization) throw new Error(`Organization ${input.organizationId} not found.`);
      return {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        planId: input.planId,
        memberCount: 0,
        createdAt: organization.createdAt,
      };
    },
    async upsertWhatsappProvider(input: WhatsappProviderInput) {
      const token = input.instanceToken ? encryptSecret(input.instanceToken) : null;
      const webhook = input.webhookSecret ? encryptSecret(input.webhookSecret) : null;
      const id = crypto.randomUUID();
      await db
        .insert(schema.organizationNotificationChannel)
        .values({
          id,
          organizationId: input.organizationId,
          channel: "evolution_whatsapp",
          instanceName: input.instanceName,
          instanceToken: token,
          webhookSecret: webhook,
          managedByPlatform: input.managedByPlatform,
        })
        .onConflictDoUpdate({
          target: [
            schema.organizationNotificationChannel.organizationId,
            schema.organizationNotificationChannel.channel,
          ],
          set: {
            instanceName: input.instanceName,
            ...(token ? { instanceToken: token } : {}),
            ...(webhook ? { webhookSecret: webhook } : {}),
            managedByPlatform: input.managedByPlatform,
          },
        });
      return {
        id,
        organizationId: input.organizationId,
        instanceName: input.instanceName,
        managedByPlatform: input.managedByPlatform,
        connected: false,
        maskedToken: input.instanceToken ? maskPlain(input.instanceToken) : "••••",
        maskedWebhookSecret: input.webhookSecret ? maskPlain(input.webhookSecret) : "••••",
      };
    },
    async listWhatsappProviders(organizationId) {
      const channels = await db.query.organizationNotificationChannel.findMany({
        ...(organizationId
          ? { where: eq(schema.organizationNotificationChannel.organizationId, organizationId) }
          : {}),
        orderBy: [desc(schema.organizationNotificationChannel.createdAt)],
      });
      return channels.map((channel) => ({
        id: channel.id,
        organizationId: channel.organizationId,
        instanceName: channel.instanceName ?? "",
        managedByPlatform: channel.managedByPlatform,
        connected: channel.connectionStatus === "connected",
        maskedToken: mask(channel.instanceToken),
        maskedWebhookSecret: mask(channel.webhookSecret),
      }));
    },
    async revokeWhatsappInstance(instanceId) {
      await db
        .update(schema.organizationNotificationChannel)
        .set({ isActive: false, instanceToken: null, webhookSecret: null })
        .where(eq(schema.organizationNotificationChannel.id, instanceId));
    },
    async listAuditLogs(input) {
      const rows = await db.query.platformAuditLog.findMany({
        where: and(
          ...(input.action ? [eq(schema.platformAuditLog.action, input.action)] : []),
          ...(input.actorUserId ? [eq(schema.platformAuditLog.actorUserId, input.actorUserId)] : []),
        ),
        orderBy: [desc(schema.platformAuditLog.createdAt)],
        limit: input.limit ?? 50,
      });
      return rows.map(
        (row): PlatformAuditRecord => ({
          id: row.id,
          actorUserId: row.actorUserId ?? "",
          actorEmail: row.actorEmail ?? "",
          action: row.action,
          targetType: row.targetType,
          targetId: row.targetId ?? "",
          summary: row.summary,
          occurredAt: row.createdAt,
        }),
      );
    },
    async findUser(userId) {
      const user = await db.query.user.findFirst({ where: eq(schema.user.id, userId) });
      if (!user) return null;
      const memberships = await db.query.member.findMany({
        where: eq(schema.member.userId, userId),
      });
      const role =
        memberships.find((item) => item.organizationId === activeOrganizationId)?.role ?? null;
      return {
        userId: user.id,
        email: user.email,
        name: user.name,
        isSuperAdmin: (user.role ?? "")
          .split(",")
          .map((value) => value.trim().toLowerCase())
          .includes("super_admin"),
        isBootstrap: false,
        organizationIds: memberships.map((item) => item.organizationId),
        organizationRole: toChurchRole(role),
      } satisfies ImpersonationTarget;
    },
  };
}
