"use server";

import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  getOrganizationEntitlements,
  invalidateOrganizationEntitlements,
} from "@/lib/platform/entitlements";
import { checkRateLimit, RATE_LIMIT_RULES } from "@/lib/rate-limit";
import { getPlatformEvolutionConfig } from "@/lib/platform/evolution-config";
// Importa os módulos de implementação (não o barrel): outras suítes mockam
// `@/lib/evolution-api` no mesmo processo e o override alcançaria estas ações.
import {
  formatPhoneNumberForEvolution,
  sendEvolutionTextMessage,
} from "@/lib/evolution/messaging";
import {
  disconnectEvolutionInstance,
  getEvolutionInstanceStatus,
} from "@/lib/evolution/instance-lifecycle";
import { decryptSecret } from "@/lib/secret-crypto";
import {
  assertChannelOwnsInstance,
  CHANNEL_OWNERSHIP_ERROR,
  markChannelNeedsRepair,
} from "@/lib/evolution/ownership";
import {
  findChurchWhatsAppChannel,
  requireChurchAdmin,
  requireWhatsAppEntitlement,
  type ChurchWhatsAppView,
} from "./shared";

/** DTO seguro: nunca inclui apiUrl, globalApiKey, instanceToken nem webhookSecret. */
export async function getChurchWhatsAppViewAction(): Promise<ChurchWhatsAppView | null> {
  const context = await requireChurchAdmin();
  if (!context) return null;

  const [entitlements, channel] = await Promise.all([
    getOrganizationEntitlements(context.organization.id),
    findChurchWhatsAppChannel(context.organization.id),
  ]);

  if (!entitlements.whatsapp.enabled) {
    return {
      state: "blocked",
      organizationId: context.organization.id,
      planName: entitlements.plan?.name ?? null,
      reason: "Este recurso ainda não está liberado no plano da sua igreja.",
    };
  }

  if (!channel?.instanceName || channel.managedByPlatform === false) {
    return {
      state: "ready",
      organizationId: context.organization.id,
      steps: [
        "Crie a conexão do WhatsApp para sua igreja.",
        "Escaneie o QR Code com o celular.",
        "Pronto: escalas e avisos chegam automaticamente.",
      ],
    };
  }

  // Se o banco diz "conectado", confirma no provedor antes de mostrar. Sem
  // isso, um `Connected` transitório do pareamento deixa a tela travada em
  // "conectado" e esconde o QR de uma instância que nunca vinculou.
  let connectionStatus = channel.connectionStatus;
  if (connectionStatus === "connected") {
    const platform = await getPlatformEvolutionConfig();
    const token = decryptSecret(channel.instanceToken);
    if (platform && token) {
      const live = await getEvolutionInstanceStatus({
        apiUrl: platform.apiUrl,
        globalApiKey: platform.globalApiKey,
        instanceToken: token,
        instanceName: channel.instanceName,
      });
      if (live.ok && !live.connected) {
        await db
          .update(schema.organizationNotificationChannel)
          .set({
            connectionStatus: "disconnected",
            connectedPhone: null,
            connectedProfileName: null,
            lastConnectedAt: null,
            lastError: live.error ?? null,
            updatedAt: new Date(),
          })
          .where(eq(schema.organizationNotificationChannel.id, channel.id));
        await invalidateOrganizationEntitlements(context.organization.id);
        connectionStatus = "disconnected";
      }
    }
  }

  // Auto-recuperação ao abrir a tela: o gate de posse antigo podia derrubar
  // uma instância saudável. Se o provedor confirma a conexão, o canal volta a
  // ficar ativo sem exigir novo pareamento.
  if (
    connectionStatus !== "connected" &&
    channel.lastError === CHANNEL_OWNERSHIP_ERROR
  ) {
    const platform = await getPlatformEvolutionConfig();
    const token = decryptSecret(channel.instanceToken);
    if (platform && token) {
      const live = await getEvolutionInstanceStatus({
        apiUrl: platform.apiUrl,
        globalApiKey: platform.globalApiKey,
        instanceToken: token,
        instanceName: channel.instanceName,
      });
      if (live.ok && live.connected) {
        await db
          .update(schema.organizationNotificationChannel)
          .set({
            connectionStatus: "connected",
            connectedPhone: live.phone ?? null,
            connectedProfileName: live.profileName ?? null,
            lastConnectedAt: new Date(),
            lastError: null,
            isActive: true,
            updatedAt: new Date(),
          })
          .where(eq(schema.organizationNotificationChannel.id, channel.id));
        await invalidateOrganizationEntitlements(context.organization.id);
        connectionStatus = "connected";
      }
    }
  }

  return {
    state: connectionStatus === "connected" ? "connected" : "pairing",
    organizationId: context.organization.id,
    instanceName: channel.instanceName,
    connectionStatus,
    connectedPhone: channel.connectedPhone,
    connectedProfileName: channel.connectedProfileName,
    lastError: channel.lastError,
    isActive: channel.isActive,
  };
}

export async function checkChurchWhatsAppStatusAction(): Promise<{
  ok: boolean;
  connected: boolean;
  state: string;
  phone: string | null;
  profileName: string | null;
  error?: string;
}> {
  const context = await requireChurchAdmin();
  if (!context) return { ok: false, connected: false, state: "unauthorized", phone: null, profileName: null };
  if (!(await requireWhatsAppEntitlement(context.organization.id))) {
    return { ok: false, connected: false, state: "not_allowed", phone: null, profileName: null };
  }
  const channel = await findChurchWhatsAppChannel(context.organization.id);
  const platform = await getPlatformEvolutionConfig();
  const token = channel ? decryptSecret(channel.instanceToken) : null;
  if (!channel?.instanceName || !platform || !token) {
    return { ok: false, connected: false, state: "not_configured", phone: null, profileName: null };
  }

  const result = await getEvolutionInstanceStatus({
    apiUrl: platform.apiUrl,
    globalApiKey: platform.globalApiKey,
    instanceToken: token,
    instanceName: channel.instanceName,
  });

  if (result.ok && channel) {
    // Auto-recuperação: o gate de posse antigo marcava como desconectado e
    // desligava o canal por engano (comparava o PushName com o nome da
    // instância). Se o provedor agora confirma a conexão, o canal volta ativo
    // sozinho — sem exigir um novo pareamento.
    const recoverFromOwnership =
      result.connected && channel.lastError === CHANNEL_OWNERSHIP_ERROR;

    await db
      .update(schema.organizationNotificationChannel)
      .set({
        connectionStatus: result.connected ? "connected" : "disconnected",
        connectedPhone: result.connected ? (result.phone ?? null) : null,
        connectedProfileName: result.connected ? (result.profileName ?? null) : null,
        lastConnectedAt: result.connected ? new Date() : null,
        lastError: result.connected ? null : (result.error ?? null),
        ...(recoverFromOwnership ? { isActive: true } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.organizationNotificationChannel.id, channel.id));

    await invalidateOrganizationEntitlements(context.organization.id);
  }

  return {
    ok: result.ok,
    connected: result.connected,
    state: result.state,
    phone: result.phone ?? null,
    profileName: result.profileName ?? null,
    error: result.error,
  };
}

export async function toggleChurchWhatsAppActiveAction(
  isActive: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const context = await requireChurchAdmin();
  if (!context) return { ok: false, error: "Sem permissão." };
  if (!(await requireWhatsAppEntitlement(context.organization.id))) {
    return { ok: false, error: "Recurso não liberado no plano da igreja." };
  }
  await db
    .update(schema.organizationNotificationChannel)
    .set({ isActive, updatedAt: new Date() })
    .where(
      and(
        eq(schema.organizationNotificationChannel.organizationId, context.organization.id),
        eq(schema.organizationNotificationChannel.channel, "evolution_whatsapp"),
      ),
    );
  await invalidateOrganizationEntitlements(context.organization.id);
  return { ok: true };
}

export async function disconnectChurchWhatsAppInstanceAction(): Promise<{
  ok: boolean;
  error?: string;
}> {
  const context = await requireChurchAdmin();
  if (!context) return { ok: false, error: "Sem permissão." };
  if (!(await requireWhatsAppEntitlement(context.organization.id))) {
    return { ok: false, error: "Recurso não liberado no plano da igreja." };
  }
  const channel = await findChurchWhatsAppChannel(context.organization.id);
  const platform = await getPlatformEvolutionConfig();
  const token = channel ? decryptSecret(channel.instanceToken) : null;
  if (channel?.instanceName && platform && token) {
    // Desconectar derruba o pareamento da instância: só faz sentido se ela
    // pertence mesmo a esta igreja. Divergência = não desconecta o número alheio.
    const ownership = await assertChannelOwnsInstance({
      channel,
      apiUrl: platform.apiUrl,
      globalApiKey: platform.globalApiKey,
    });
    if (!ownership.ok) {
      if (ownership.reason !== "legacy_channel") {
        if (ownership.reason === "instance_unreachable") {
          return {
            ok: false,
            error:
              "Não foi possível consultar a instância agora. Tente novamente em instantes.",
          };
        }
        await markChannelNeedsRepair(context.organization.id, channel.id);
        await invalidateOrganizationEntitlements(context.organization.id);
        return { ok: false, error: CHANNEL_OWNERSHIP_ERROR };
      }
    } else {
      const result = await disconnectEvolutionInstance({
        apiUrl: platform.apiUrl,
        globalApiKey: platform.globalApiKey,
        instanceToken: token,
        instanceName: channel.instanceName,
      });
      if (!result.ok) return { ok: false, error: result.error };
    }
  }

  await db
    .update(schema.organizationNotificationChannel)
    .set({
      connectionStatus: "disconnected",
      connectedPhone: null,
      connectedProfileName: null,
      lastConnectedAt: null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(schema.organizationNotificationChannel.organizationId, context.organization.id),
        eq(schema.organizationNotificationChannel.channel, "evolution_whatsapp"),
      ),
    );
  await invalidateOrganizationEntitlements(context.organization.id);
  return { ok: true };
}

export async function sendChurchWhatsAppTestMessageAction(
  recipientPhone: string,
): Promise<{ ok: boolean; error?: string }> {
  const context = await requireChurchAdmin();
  if (!context) return { ok: false, error: "Sem permissão." };
  const decision = await checkRateLimit(
    `church-whatsapp:test:${context.organization.id}:${context.session?.user?.id ?? "unknown"}`,
    RATE_LIMIT_RULES.churchWhatsApp,
  );
  if (!decision.allowed) {
    return {
      ok: false,
      error: `Muitos testes de WhatsApp. Aguarde ${decision.retryAfter ?? 60} segundos.`,
    };
  }
  if (!(await requireWhatsAppEntitlement(context.organization.id))) {
    return { ok: false, error: "Recurso não liberado no plano da igreja." };
  }

  // Não enviar pelo número de outra igreja: posse verificada antes do envio.
  const [channel, platform] = await Promise.all([
    findChurchWhatsAppChannel(context.organization.id),
    getPlatformEvolutionConfig(),
  ]);
  if (channel?.instanceName && platform) {
    const ownership = await assertChannelOwnsInstance({
      channel,
      apiUrl: platform.apiUrl,
      globalApiKey: platform.globalApiKey,
    });
    if (!ownership.ok && ownership.reason !== "legacy_channel") {
      if (ownership.reason === "instance_unreachable") {
        return {
          ok: false,
          error:
            "Não foi possível consultar a instância agora. Tente novamente em instantes.",
        };
      }
      await markChannelNeedsRepair(context.organization.id, channel.id);
      return { ok: false, error: CHANNEL_OWNERSHIP_ERROR };
    }
  }

  const formatted = formatPhoneNumberForEvolution(recipientPhone);
  if (!formatted) return { ok: false, error: "Número de WhatsApp inválido." };

  const { config } = await import("@/lib/notification-service").then((m) =>
    m.getOrganizationEvolutionConfig(context.organization.id),
  );
  if (!config) return { ok: false, error: "Canal de WhatsApp indisponível para a igreja." };

  return sendEvolutionTextMessage({
    config,
    to: formatted,
    text:
      `✅ *Teste de Conexão - OpenMinistry*\n\n` +
      `A integração da igreja *${context.organization.name}* está funcionando!\n\n` +
      `Enviado em: ${new Date().toLocaleString("pt-BR")}`,
  });
}
