import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { getAppBaseUrl } from "@/lib/app-url";
import { getOrganizationContext } from "@/lib/organizations";
import { getOrganizationEntitlements } from "@/lib/platform/entitlements";

export type ChurchWhatsAppView =
  | {
      state: "blocked";
      organizationId: string;
      planName: string | null;
      reason: string;
    }
  | {
      state: "ready";
      organizationId: string;
      steps: string[];
    }
  | {
      state: "pairing" | "connected";
      organizationId: string;
      instanceName: string;
      connectionStatus: string;
      connectedPhone: string | null;
      connectedProfileName: string | null;
      lastError: string | null;
      isActive: boolean;
    };

/**
 * Mensagens administrativas por causa raiz. Nunca incluem segredos, URLs da
 * Evolution ou tokens — apenas o próximo passo para o administrador.
 */
export const CHURCH_WHATSAPP_CONNECTION_MISSING =
  "Conexão não encontrada. Crie a conexão do WhatsApp em Configurações.";
export const CHURCH_WHATSAPP_PROVIDER_NOT_CONFIGURED =
  "Provedor de WhatsApp não configurado. Verifique a integração global Evolution.";
export const CHURCH_WHATSAPP_INSTANCE_TOKEN_INVALID =
  "Token da instância inválido. Reconfigure ou recrie a conexão do WhatsApp.";

export async function requireChurchAdmin() {
  const context = await getOrganizationContext();
  if (!context?.isAdmin) return null;
  return context;
}

export function webhookUrl(secret: string): string {
  return `${getAppBaseUrl().replace(/\/+$/, "")}/api/webhooks/evolution?token=${secret}`;
}

export async function requireWhatsAppEntitlement(
  organizationId: string,
): Promise<boolean> {
  const entitlements = await getOrganizationEntitlements(organizationId);
  return entitlements.whatsapp.enabled;
}

export function findChurchWhatsAppChannel(organizationId: string) {
  return db.query.organizationNotificationChannel.findFirst({
    where: and(
      eq(schema.organizationNotificationChannel.organizationId, organizationId),
      eq(schema.organizationNotificationChannel.channel, "evolution_whatsapp"),
    ),
  });
}
