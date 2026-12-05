import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { cacheDelete } from "@/lib/cache";
import { checkEvolutionInstanceOwnership } from "@/lib/evolution/instance-lifecycle";
import { decryptSecret } from "@/lib/secret-crypto";

export type ChannelOwnershipFailure =
  | "missing_channel"
  | "missing_instance"
  | "unreadable_token"
  | "global_key"
  | "ownership_mismatch"
  | "instance_unreachable"
  | "legacy_channel";

export type ChannelOwnershipResult =
  | { ok: true }
  | { ok: false; reason: ChannelOwnershipFailure };

export const CHANNEL_OWNERSHIP_ERROR =
  "A instância do WhatsApp não pertence a esta igreja. Gere um novo QR Code para reconectar com segurança.";

type ChannelLike = Pick<
  typeof schema.organizationNotificationChannel.$inferSelect,
  "instanceName" | "instanceToken" | "managedByPlatform"
>;

/**
 * Verificação única de posse da instância Evolution por canal.
 *
 * Fail-closed: sem nome, token ilegível, token igual à chave global da
 * plataforma ou `/instance/status` que não confirma o nome gravado — nada
 * envia, nada desconecta.
 *
 * Canais legados (`managedByPlatform === false`) não têm instância da
 * plataforma a reivindicar: usam `apiUrl`/`apiKey` próprios da igreja, então a
 * posse cross-tenant não se aplica e a proteção fica por conta da validação de
 * URL do `evolutionFetch`. Eles retornam `legacy_channel` para o chamador
 * decidir explicitamente seguir.
 */
export async function assertChannelOwnsInstance({
  channel,
  apiUrl,
  globalApiKey,
}: {
  channel: ChannelLike | null;
  apiUrl: string;
  globalApiKey: string;
}): Promise<ChannelOwnershipResult> {
  if (!channel) return { ok: false, reason: "missing_channel" };
  if (channel.managedByPlatform === false) return { ok: false, reason: "legacy_channel" };
  if (!channel.instanceName) return { ok: false, reason: "missing_instance" };

  const token = decryptSecret(channel.instanceToken);
  if (!token) return { ok: false, reason: "unreadable_token" };
  // Rejeita a chave global sem nenhuma chamada de rede.
  if (token.trim() === globalApiKey.trim()) return { ok: false, reason: "global_key" };

  const status = await checkEvolutionInstanceOwnership({
    apiUrl,
    instanceToken: token,
    instanceName: channel.instanceName,
    globalApiKey,
  });
  if (status === "unreachable") return { ok: false, reason: "instance_unreachable" };
  if (status === "mismatch") return { ok: false, reason: "ownership_mismatch" };
  return { ok: true };
}

/**
 * Marca o canal como precisando de novo pareamento e derruba o cache de
 * configuração para que envios seguintes não usem a instância divergente.
 * Nunca grava nem devolve token.
 */
export async function markChannelNeedsRepair(
  organizationId: string,
  channelId?: string,
): Promise<void> {
  const set = {
    connectionStatus: "disconnected" as const,
    connectedPhone: null,
    connectedProfileName: null,
    lastConnectedAt: null,
    isActive: false,
    lastError: CHANNEL_OWNERSHIP_ERROR,
    updatedAt: new Date(),
  };
  if (channelId) {
    await db
      .update(schema.organizationNotificationChannel)
      .set(set)
      .where(eq(schema.organizationNotificationChannel.id, channelId));
  } else {
    await db
      .update(schema.organizationNotificationChannel)
      .set(set)
      .where(
        and(
          eq(schema.organizationNotificationChannel.organizationId, organizationId),
          eq(schema.organizationNotificationChannel.channel, "evolution_whatsapp"),
        ),
      );
  }
  await cacheDelete(`org:${organizationId}:evolution-config:v2`);
}