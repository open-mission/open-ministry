import type { ChurchWhatsAppView } from "@/app/actions/church-whatsapp";

export type WhatsAppIntegrationPayload = {
  state: "blocked" | "ready" | "pairing" | "connected";
  connectionStatus: string | null;
  connectedPhone: string | null;
  connectedProfileName: string | null;
  providerConfigured: boolean;
  instanceNameMasked: string | null;
  lastError: string | null;
  isActive: boolean;
};

const BLOCKED_REASON =
  "Este recurso ainda não está liberado no plano da sua igreja.";

const READY_STEPS = [
  "Crie a conexão do WhatsApp para sua igreja.",
  "Escaneie o QR Code com o celular.",
  "Pronto: escalas e avisos chegam automaticamente.",
];

/**
 * Adapta `GET /settings/whatsapp` ao formato que a tela de Configurações já
 * usava. A v1 não envia `planName` e mascara o nome da instância de propósito;
 * o restante (estado, telefone, perfil, último erro) vem direto do endpoint.
 */
export function toChurchWhatsAppView({
  organizationId,
  whatsapp,
}: {
  organizationId: string;
  whatsapp: WhatsAppIntegrationPayload | null;
}): ChurchWhatsAppView | null {
  if (!whatsapp) return null;

  if (whatsapp.state === "blocked") {
    return {
      state: "blocked",
      organizationId,
      planName: null,
      reason: BLOCKED_REASON,
    };
  }

  if (whatsapp.state === "ready") {
    return { state: "ready", organizationId, steps: [...READY_STEPS] };
  }

  return {
    state: whatsapp.state,
    organizationId,
    instanceName: whatsapp.instanceNameMasked ?? "Conexão do WhatsApp",
    connectionStatus: whatsapp.connectionStatus ?? whatsapp.state,
    connectedPhone: whatsapp.connectedPhone,
    connectedProfileName: whatsapp.connectedProfileName,
    lastError: whatsapp.lastError,
    isActive: whatsapp.isActive,
  };
}
