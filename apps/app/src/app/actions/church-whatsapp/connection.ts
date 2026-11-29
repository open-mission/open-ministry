"use server";

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  getOrganizationEntitlements,
  invalidateOrganizationEntitlements,
} from "@/lib/platform/entitlements";
import { checkRateLimit, RATE_LIMIT_RULES } from "@/lib/rate-limit";
import { getPlatformEvolutionConfig } from "@/lib/platform/evolution-config";
import {
  connectEvolutionInstance,
  createEvolutionInstance,
  getEvolutionInstanceQr,
} from "@/lib/evolution-api";
import { encryptSecret, decryptSecret } from "@/lib/secret-crypto";
import {
  CHURCH_WHATSAPP_CONNECTION_MISSING,
  CHURCH_WHATSAPP_PROVIDER_NOT_CONFIGURED,
  findChurchWhatsAppChannel,
  requireChurchAdmin,
  requireWhatsAppEntitlement,
  webhookUrl,
} from "./shared";

type ChurchWhatsAppProvisionResult =
  | { ok: true; qrCode?: string; pairingCode?: string }
  | { ok: false; error?: string };

/**
 * Fluxo único de criação + pareamento da instância Evolution. Usado tanto na
 * criação inicial quanto na recriação de um canal cujo token se perdeu.
 */
async function provisionChurchWhatsAppInstance({
  organizationId,
  instanceName,
  channel,
  platform,
}: {
  organizationId: string;
  instanceName: string;
  channel: { id: string } | null;
  platform: { apiUrl: string; globalApiKey: string };
}): Promise<ChurchWhatsAppProvisionResult> {
  const secret = randomUUID();
  const hook = webhookUrl(secret);

  const created = await createEvolutionInstance({
    apiUrl: platform.apiUrl,
    globalApiKey: platform.globalApiKey,
    instanceName,
    webhookUrl: hook,
  });
  if (!created.ok) return { ok: false, error: created.error };

  const token = created.instanceToken;
  if (!token) {
    return { ok: false, error: "A Evolution não devolveu o token da instância." };
  }

  const connected = await connectEvolutionInstance({
    apiUrl: platform.apiUrl,
    globalApiKey: platform.globalApiKey,
    instanceToken: token,
    instanceName,
    webhookUrl: hook,
  });
  if (!connected.ok) return { ok: false, error: connected.error };

  // A Evolution Go publica o QR em /instance/qr; versões antigas já
  // devolviam o QR na resposta de connect.
  const qr =
    connected.qrCode || connected.pairingCode
      ? { ok: true as const, qrCode: connected.qrCode, pairingCode: connected.pairingCode }
      : await getEvolutionInstanceQr({ apiUrl: platform.apiUrl, instanceToken: token });
  if (!qr.ok) return { ok: false, error: qr.error ?? "Não foi possível obter o QR Code." };

  const values = {
    instanceName,
    instanceToken: encryptSecret(token),
    webhookSecret: secret,
    connectionStatus: "disconnected",
    managedByPlatform: true,
    // Migração legada: remove a URL e a chave da igreja, que passam a ser
    // exclusivas da configuração global da plataforma.
    apiUrl: null,
    apiKey: null,
    isActive: true,
    updatedAt: new Date(),
  };
  if (channel) {
    await db
      .update(schema.organizationNotificationChannel)
      .set(values)
      .where(eq(schema.organizationNotificationChannel.id, channel.id));
  } else {
    await db.insert(schema.organizationNotificationChannel).values({
      id: randomUUID(),
      organizationId,
      channel: "evolution_whatsapp",
      ...values,
    });
  }

  await invalidateOrganizationEntitlements(organizationId);
  return { ok: true, qrCode: qr.qrCode, pairingCode: qr.pairingCode };
}

export async function createChurchWhatsAppInstanceAction(): Promise<{
  ok: boolean;
  qrCode?: string;
  pairingCode?: string;
  error?: string;
}> {
  const context = await requireChurchAdmin();
  if (!context) return { ok: false, error: "Apenas administradores podem criar a conexão." };
  const entitlements = await getOrganizationEntitlements(context.organization.id);
  if (!entitlements.whatsapp.enabled) {
    return { ok: false, error: "Recurso não liberado no plano da igreja." };
  }

  const channel = await findChurchWhatsAppChannel(context.organization.id);
  if (channel?.instanceName && channel.managedByPlatform !== false) {
    return { ok: false, error: "A igreja já possui uma instância. Use 'Recriar QR Code'." };
  }

  const platform = await getPlatformEvolutionConfig();
  if (!platform) return { ok: false, error: "Provedor de WhatsApp indisponível no momento." };

  return provisionChurchWhatsAppInstance({
    organizationId: context.organization.id,
    instanceName: `om-${context.organization.slug}`.slice(0, 60),
    channel: channel ?? null,
    platform,
  });
}

export async function refreshChurchWhatsAppQrAction(): Promise<{
  ok: boolean;
  qrCode?: string;
  pairingCode?: string;
  error?: string;
}> {
  const context = await requireChurchAdmin();
  if (!context) return { ok: false, error: "Sem permissão." };
  const decision = await checkRateLimit(
    `church-whatsapp:reconnect:${context.organization.id}:${context.session?.user?.id ?? "unknown"}`,
    RATE_LIMIT_RULES.churchWhatsApp,
  );
  if (!decision.allowed) {
    return {
      ok: false,
      error: `Muitas tentativas de reconexão. Aguarde ${decision.retryAfter ?? 60} segundos.`,
    };
  }
  if (!(await requireWhatsAppEntitlement(context.organization.id))) {
    return { ok: false, error: "Recurso não liberado no plano da igreja." };
  }

  // Cada causa raiz tem uma mensagem explícita para o administrador; nunca
  // expor token, URL ou chave da Evolution.
  const channel = await findChurchWhatsAppChannel(context.organization.id);
  if (!channel?.instanceName) {
    return { ok: false, error: CHURCH_WHATSAPP_CONNECTION_MISSING };
  }

  const platform = await getPlatformEvolutionConfig();
  if (!platform) {
    return { ok: false, error: CHURCH_WHATSAPP_PROVIDER_NOT_CONFIGURED };
  }

  // Sem token utilizável (ausente ou indecifrável) não há como renovar o QR:
  // recria a instância pelo mesmo fluxo de criação e grava o novo token
  // cifrado na linha existente.
  const token = decryptSecret(channel.instanceToken);
  if (!token) {
    return provisionChurchWhatsAppInstance({
      organizationId: context.organization.id,
      instanceName: `om-${context.organization.slug}`.slice(0, 60),
      channel,
      platform,
    });
  }

  // Nunca gerar um segredo de webhook sem persisti-lo: o token usado pelo
  // Evolution precisa ser exatamente o mesmo gravado no banco.
  let webhookSecret = channel.webhookSecret;
  if (!webhookSecret) {
    webhookSecret = randomUUID();
    await db
      .update(schema.organizationNotificationChannel)
      .set({ webhookSecret, updatedAt: new Date() })
      .where(eq(schema.organizationNotificationChannel.id, channel.id));
  }

  const result = await connectEvolutionInstance({
    apiUrl: platform.apiUrl,
    globalApiKey: platform.globalApiKey,
    instanceToken: token,
    instanceName: channel.instanceName,
    webhookUrl: webhookUrl(webhookSecret),
  });
  if (!result.ok || result.qrCode || result.pairingCode) return result;

  return getEvolutionInstanceQr({ apiUrl: platform.apiUrl, instanceToken: token });
}
