import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { toChurchWhatsAppView } from "@/lib/settings-view-adapters";

const base = {
  connectionStatus: null,
  connectedPhone: null,
  connectedProfileName: null,
  providerConfigured: true,
  instanceNameMasked: "omin•••••",
  lastError: null,
  isActive: true,
};

describe("toChurchWhatsAppView", () => {
  test("estado bloqueado usa a cópia da tela sem plano", () => {
    expect(
      toChurchWhatsAppView({
        organizationId: "org-1",
        whatsapp: { ...base, state: "blocked" },
      }),
    ).toEqual({
      state: "blocked",
      organizationId: "org-1",
      planName: null,
      reason: "Este recurso ainda não está liberado no plano da sua igreja.",
    });
  });

  test("estado pronto devolve os três passos", () => {
    const view = toChurchWhatsAppView({
      organizationId: "org-1",
      whatsapp: { ...base, state: "ready" },
    });

    expect(view?.state).toBe("ready");
    if (view?.state === "ready") expect(view.steps).toHaveLength(3);
  });

  test("conectado preserva telefone, perfil e mascara a instância", () => {
    expect(
      toChurchWhatsAppView({
        organizationId: "org-1",
        whatsapp: {
          ...base,
          state: "connected",
          connectionStatus: "connected",
          connectedPhone: "+55 11 99999-0000",
          connectedProfileName: "Igreja Esperança",
        },
      }),
    ).toMatchObject({
      state: "connected",
      instanceName: "omin•••••",
      connectionStatus: "connected",
      connectedPhone: "+55 11 99999-0000",
      isActive: true,
    });
  });

  test("sem resposta da v1 não quebra a tela", () => {
    expect(
      toChurchWhatsAppView({ organizationId: "org-1", whatsapp: null }),
    ).toBeNull();
  });
});

describe("tela de Configurações na v1", () => {
  const appRoot = join(import.meta.dir, "../../..");

  const files = [
    "src/app/(app)/settings/page.tsx",
    "src/components/settings/active-sessions-card.tsx",
    "src/components/settings/passkeys-card.tsx",
  ];

  test("as leituras e mutações migradas não usam mais server action de settings", () => {
    for (const file of files) {
      const source = readFileSync(join(appRoot, file), "utf8");
      // Só tipo pode vir do módulo de actions; nenhuma função é importada.
      expect(source, file).not.toMatch(
        /import \{[^}]*\} from "@\/app\/actions\/settings"/,
      );
      expect(source, file).not.toContain("getUserSessionsAction");
      expect(source, file).not.toContain("getUserPasskeysAction");
      expect(source, file).not.toContain("deletePasskeyAction");
      expect(source, file).not.toContain("revokeSessionAction");
      expect(source, file).not.toContain("getChurchWhatsAppViewAction");
      expect(source, file).not.toContain("getOrganizationPermissionSettingsAction");
    }
  });

  test("a página lê whatsapp, permissões, sessões, passkeys e calendário pela v1", () => {
    const page = readFileSync(join(appRoot, files[0]), "utf8");

    expect(page).toContain('apiV1Server<SessionItem[]>("/settings/sessions")');
    expect(page).toContain('apiV1Server<PasskeyViewItem[]>("/settings/passkeys")');
    expect(page).toContain('"/settings/calendar"');
    expect(page).toContain('"/settings/whatsapp"');
    expect(page).toContain('"/settings/permissions"');
  });
});
