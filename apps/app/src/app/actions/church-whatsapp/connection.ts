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
  getEvolutionInstanceStatus,
  listEvolutionInstances,
  validateEvolutionInstanceToken,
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

/**
 * A Evolution responde HTTP 500 quando o nome já existe (o erro interno é
 * genérico), então cada tentativa usa um nome único. O slug entra apenas como
 * rótulo legível: a identidade do recurso é o nome completo gravado no canal,
 * nunca um prefixo derivado do slug (que a própria igreja pode editar).
 */
function buildChurchWhatsAppInstanceName(slug: string): string {
  const base = `om-${slug}`.slice(0, 51);
  return `${base}-${randomUUID().slice(0, 8)}`;
}

type ChurchWhatsAppProvisionResult = {
  ok: boolean;
  /** Verdadeiro quando a instância já está pareada (não há QR a exibir). */
  alreadyConnected?: boolean;
  qrCode?: string;
  pairingCode?: string;
  passkeyStage?: string;
  passkeyOpenUrl?: string;
  error?: string;
};

/**
 * Fluxo único de criação + pareamento da instância Evolution. Usado tanto na
 * criação inicial quanto na recriação de um canal cujo token se perdeu.
 */
async function provisionChurchWhatsAppInstance({
  organizationId,
  slug,
  channel,
  platform,
}: {
  organizationId: string;
  slug: string;
  channel: { id: string; instanceName?: string | null } | null;
  platform: { apiUrl: string; globalApiKey: string };
}): Promise<ChurchWhatsAppProvisionResult> {
  const secret = randomUUID();
  const hook = webhookUrl(secret);

  // Só reaproveitamos a instância que já está gravada neste canal, casando o
  // NOME EXATO. Comparar por prefixo de slug permitiria que outra igreja
  // adotasse a instância de uma vítima editando o próprio slug.
  const storedName = channel?.instanceName?.trim() || null;
  let instanceName: string | null = null;
  let token: string | null = null;
  if (storedName) {
    const listed = await listEvolutionInstances({
      apiUrl: platform.apiUrl,
      globalApiKey: platform.globalApiKey,
    });
    const candidate = listed.instances.find(
      (item) => item.name === storedName && Boolean(item.token),
    );
    // O token de `/instance/all` não é confiável: só é usado depois de uma
    // chamada autenticada que prove que a instância responde.
    if (
      candidate?.token &&
      (await validateEvolutionInstanceToken({
        apiUrl: platform.apiUrl,
        instanceToken: candidate.token,
        instanceName: storedName,
        globalApiKey: platform.globalApiKey,
      }))
    ) {
      instanceName = storedName;
      token = candidate.token;
    }
  }

  instanceName = instanceName ?? buildChurchWhatsAppInstanceName(slug);
  if (!token) {
    const created = await createEvolutionInstance({
      apiUrl: platform.apiUrl,
      globalApiKey: platform.globalApiKey,
      instanceName,
      webhookUrl: hook,
    });
    if (!created.ok) return { ok: false, error: created.error };
    token = created.instanceToken ?? null;
    if (!token) {
      return { ok: false, error: "A Evolution não devolveu o token da instância." };
    }
  }

  // Gravamos nome e token antes de conectar: se o connect ou o QR falharem, a
  // linha já aponta para esta instância e a próxima tentativa a reaproveita em
  // vez de criar outra.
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
    connected.qrCode ||
    connected.pairingCode ||
    connected.passkeyStage ||
    connected.passkeyOpenUrl
      ? {
          ok: true as const,
          qrCode: connected.qrCode,
          pairingCode: connected.pairingCode,
          passkeyStage: connected.passkeyStage,
          passkeyOpenUrl: connected.passkeyOpenUrl,
        }
      : await getEvolutionInstanceQr({ apiUrl: platform.apiUrl, instanceToken: token });
  if (!qr.ok) return { ok: false, error: qr.error ?? "Não foi possível obter o QR Code." };

  return {
    ok: true,
    qrCode: qr.qrCode,
    pairingCode: qr.pairingCode,
    passkeyStage: qr.passkeyStage,
    passkeyOpenUrl: qr.passkeyOpenUrl,
  };
}

export async function createChurchWhatsAppInstanceAction(): Promise<ChurchWhatsAppProvisionResult> {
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
    slug: context.organization.slug,
    channel: channel ?? null,
    platform,
  });
}

export async function refreshChurchWhatsAppQrAction(): Promise<ChurchWhatsAppProvisionResult> {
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
      slug: context.organization.slug,
      channel,
      platform,
    });
  }

  // Revalidação de posse a cada renovação: um canal que já foi vítima do
  // sequestro por prefixo pode ter o token/nome da vítima gravados. Se a
  // instância não responde ou responde por outro nome, força novo provisionamento
  // em vez de conectar com a instância alheia.
  const ownsInstance = await validateEvolutionInstanceToken({
    apiUrl: platform.apiUrl,
    instanceToken: token,
    instanceName: channel.instanceName,
    globalApiKey: platform.globalApiKey,
  });
  if (!ownsInstance) {
    return provisionChurchWhatsAppInstance({
      organizationId: context.organization.id,
      slug: context.organization.slug,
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
  if (
    !result.ok ||
    result.qrCode ||
    result.pairingCode ||
    result.passkeyStage ||
    result.passkeyOpenUrl
  ) {
    return result;
  }

  const qr = await getEvolutionInstanceQr({ apiUrl: platform.apiUrl, instanceToken: token });
  if (qr.alreadyLoggedIn) {
    // A instância está logada, mas o canal ainda não sabia (webhook perdido).
    // Sincroniza o estado em vez de mostrar erro de QR.
    const status = await getEvolutionInstanceStatus({
      apiUrl: platform.apiUrl,
      globalApiKey: platform.globalApiKey,
      instanceToken: token,
      instanceName: channel.instanceName,
    });
    await db
      .update(schema.organizationNotificationChannel)
      .set({
        connectionStatus: status.connected ? "connected" : "disconnected",
        connectedPhone: status.connected ? (status.phone ?? null) : null,
        connectedProfileName: status.connected ? (status.profileName ?? null) : null,
        lastConnectedAt: status.connected ? new Date() : null,
        lastError: status.connected ? null : (status.error ?? null),
        updatedAt: new Date(),
      })
      .where(eq(schema.organizationNotificationChannel.id, channel.id));
    await invalidateOrganizationEntitlements(context.organization.id);
    return { ok: true, alreadyConnected: status.connected };
  }
  return qr;
}
