import { afterAll, describe, expect, it, mock } from "bun:test";
import { createElement, Fragment, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

mock.module("server-only", () => ({}));
mock.module("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  usePathname: () => "/settings",
  redirect: () => {},
}));
mock.module("@/components/settings/evolution-message-logs", () => ({
  EvolutionMessageLogsCard: () =>
    createElement("div", { "data-testid": "evolution-logs-stub" }, "Histórico WhatsApp"),
}));
mock.module("@/hooks/use-device-sessions", () => ({
  useDeviceSessions: () => ({ sessions: [] }),
}));
mock.module("@/components/ui/dropdown-menu", () => {
  const passthrough = ({ children }: { children?: ReactNode }) =>
    createElement(Fragment, null, children);

  return {
    DropdownMenu: passthrough,
    DropdownMenuContent: passthrough,
    DropdownMenuGroup: passthrough,
    DropdownMenuItem: passthrough,
    DropdownMenuLabel: passthrough,
    DropdownMenuSeparator: () => null,
    DropdownMenuTrigger: passthrough,
  };
});

afterAll(() => {
  mock.restore();
});

const { AdminEvolutionApiCard, normalizeQrCodeSrc } = await import(
  "@/components/settings/admin-evolution-api-card"
);
const { UserMenuDrawer } = await import("@/components/app/user-menu-drawer");

describe("AdminEvolutionApiCard — WhatsApp gerenciado pela plataforma", () => {
  it("renderiza Estado A (blocked) com motivo do plano e sem expor credenciais técnicas", () => {
    const html = renderToStaticMarkup(
      createElement(AdminEvolutionApiCard, {
        initialView: {
          state: "blocked",
          organizationId: "org-1",
          planName: "Gratuito",
          reason: "Este recurso ainda não está liberado no plano da sua igreja.",
        },
      }),
    );

    expect(html).toContain("Plano Gratuito");
    expect(html).toContain(
      "Este recurso ainda não está liberado no plano da sua igreja.",
    );
    expect(html).not.toContain("apiUrl");
    expect(html).not.toContain("globalApiKey");
    expect(html).not.toContain("webhookUrl");
  });

  it("renderiza Estado B (ready) com os 3 passos e CTA de criação da conexão", () => {
    const html = renderToStaticMarkup(
      createElement(AdminEvolutionApiCard, {
        initialView: {
          state: "ready",
          organizationId: "org-1",
          steps: [
            "Crie a conexão do WhatsApp para sua igreja.",
            "Escaneie o QR Code com o celular.",
            "Pronto: escalas e avisos chegam automaticamente.",
          ],
        },
      }),
    );

    expect(html).toContain("Pronto para conectar");
    expect(html).toContain("Ative o WhatsApp da sua igreja");
    expect(html).toContain("Criar conexão com WhatsApp");
    expect(html).not.toContain("apiUrl");
    expect(html).not.toContain("apiKey");
    expect(html).not.toContain("webhookUrl");
  });

  it("renderiza Estado C (pairing) com erro de reconexão quando presente, ações e histórico", () => {
    const html = renderToStaticMarkup(
      createElement(AdminEvolutionApiCard, {
        initialView: {
          state: "pairing",
          organizationId: "org-1",
          instanceName: "om-igreja-pcm",
          connectionStatus: "disconnected",
          connectedPhone: null,
          connectedProfileName: null,
          lastError: "Sessão desconectada no aparelho",
          isActive: true,
        },
      }),
    );

    expect(html).toContain("om-igreja-pcm");
    expect(html).toContain("Sessão desconectada no aparelho");
    expect(html).toContain("Gerar QR Code");
    expect(html).toContain("Verificar conexão");
    expect(html).toContain("Desconectar");
    expect(html).toContain("Histórico WhatsApp");
    expect(html).not.toContain("apiUrl");
    expect(html).not.toContain("globalApiKey");
    expect(html).not.toContain("webhookUrl");
  });

  it("renderiza Estado D (connected) com perfil, envio de teste e aviso quando pausado", () => {
    const connectedHtml = renderToStaticMarkup(
      createElement(AdminEvolutionApiCard, {
        initialView: {
          state: "connected",
          organizationId: "org-1",
          instanceName: "om-igreja-pcm",
          connectionStatus: "connected",
          connectedPhone: "+55 11 99999-8888",
          connectedProfileName: "Secretaria PCM",
          lastError: null,
          isActive: true,
        },
      }),
    );

    expect(connectedHtml).toContain("Conectado");
    expect(connectedHtml).toContain("Secretaria PCM");
    expect(connectedHtml).toContain("+55 11 99999-8888");
    expect(connectedHtml).toContain("Enviar mensagem de teste");
    expect(connectedHtml).toContain("Enviar teste agora");
    expect(connectedHtml).toContain("Histórico WhatsApp");

    const pausedHtml = renderToStaticMarkup(
      createElement(AdminEvolutionApiCard, {
        initialView: {
          state: "connected",
          organizationId: "org-1",
          instanceName: "om-igreja-pcm",
          connectionStatus: "connected",
          connectedPhone: "+55 11 99999-8888",
          connectedProfileName: "Secretaria PCM",
          lastError: null,
          isActive: false,
        },
      }),
    );

    expect(pausedHtml).toContain("Pausado");
    expect(pausedHtml).toContain("envios automáticos estão pausados");
  });

  it("garante que o código-fonte do cartão da igreja nunca contenha campos apiUrl, apiKey ou webhookUrl", async () => {
    const source = await Bun.file(
      new URL("../admin-evolution-api-card.tsx", import.meta.url),
    ).text();

    expect(source).not.toContain("apiUrl");
    expect(source).not.toContain("apiKey");
    expect(source).not.toContain("globalApiKey");
    expect(source).not.toContain("webhookUrl");
  });

  it("aceita apenas data:image/(png|jpeg|webp);base64 ou base64 puro válido em normalizeQrCodeSrc", () => {
    expect(normalizeQrCodeSrc("QRBASE64")).toBe("data:image/png;base64,QRBASE64");
    expect(
      normalizeQrCodeSrc("  data:image/PNG;base64,iVBORw0KGgo=  "),
    ).toBe("data:image/png;base64,iVBORw0KGgo=");
    expect(normalizeQrCodeSrc("data:image/jpeg;base64,/9j/4AAQ")).toBe(
      "data:image/jpeg;base64,/9j/4AAQ",
    );
    expect(normalizeQrCodeSrc("data:image/webp;base64,UklGRh4=")).toBe(
      "data:image/webp;base64,UklGRh4=",
    );

    expect(normalizeQrCodeSrc("data:image/svg+xml;base64,PHN2Zz4=")).toBeNull();
    expect(normalizeQrCodeSrc("data:image/svg+xml;utf8,<svg></svg>")).toBeNull();
    expect(normalizeQrCodeSrc("<svg onload=alert(1)></svg>")).toBeNull();
    expect(normalizeQrCodeSrc("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(normalizeQrCodeSrc("data:image/gif;base64,R0lGODlh")).toBeNull();
    expect(normalizeQrCodeSrc("http://evil.test/qr.png")).toBeNull();
    expect(normalizeQrCodeSrc("https://evil.test/qr.png")).toBeNull();
    expect(normalizeQrCodeSrc("data:image/png;base64,not valid!")).toBeNull();
    expect(normalizeQrCodeSrc("   ")).toBeNull();
    expect(normalizeQrCodeSrc(null)).toBeNull();
  });

  it("aceita as variantes reais do QR da Evolution Go sem perder a allowlist", () => {
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

    // Base64 quebrado em linhas (\n) — o caso que derrubava a imagem.
    expect(normalizeQrCodeSrc(`data:image/png;base64,${png.slice(0, 40)}\n${png.slice(40)}`)).toBe(
      `data:image/png;base64,${png}`,
    );
    // CRLF e espaços.
    expect(
      normalizeQrCodeSrc(`data:image/png;base64,${png.slice(0, 40)}\r\n  ${png.slice(40)}`),
    ).toBe(`data:image/png;base64,${png}`);
    // Base64 puro com quebra de linha.
    expect(normalizeQrCodeSrc(`${png.slice(0, 40)}\n${png.slice(40)}`)).toBe(
      `data:image/png;base64,${png}`,
    );
    // MIME `image/jpg` (Evolution/outros provedores) vira `image/jpeg`.
    expect(normalizeQrCodeSrc("data:image/jpg;base64,/9j/4AAQ")).toBe(
      "data:image/jpeg;base64,/9j/4AAQ",
    );
    // Payload URL-encoded.
    expect(normalizeQrCodeSrc("data:image/png;base64,iVBORw0KGgo%3D")).toBe(
      "data:image/png;base64,iVBORw0KGgo=",
    );
    // Formato persistido pela Evolution Go: imagem + "|<código bruto>".
    expect(
      normalizeQrCodeSrc(`data:image/png;base64,${png}|2@abc/def+ghi=`),
    ).toBe(`data:image/png;base64,${png}`);
    // Sem padding final — completa e valida.
    expect(normalizeQrCodeSrc(`data:image/png;base64,${png.slice(0, 43)}`)).not.toBeNull();

    // Allowlist continua valendo.
    expect(normalizeQrCodeSrc("data:image/svg+xml;base64,PHN2Zz4=")).toBeNull();
    expect(normalizeQrCodeSrc("https://evil.test/qr.png")).toBeNull();
  });

  it("renderiza <img> apenas para QR Code válido e exibe aviso limpo quando o QR Code é rejeitado", () => {
    const basePairing = {
      state: "pairing" as const,
      organizationId: "org-1",
      instanceName: "om-igreja-pcm",
      connectionStatus: "disconnected",
      connectedPhone: null,
      connectedProfileName: null,
      lastError: null,
      isActive: true,
    };

    const validHtml = renderToStaticMarkup(
      createElement(AdminEvolutionApiCard, {
        initialView: basePairing,
        initialQrCode: "QRBASE64",
      }),
    );
    expect(validHtml).toContain('src="data:image/png;base64,QRBASE64"');
    expect(validHtml).toContain("Recriar QR Code");

    for (const maliciousQr of [
      "data:image/svg+xml;utf8,<svg onload=alert(1)></svg>",
      "<svg onload=alert(1)></svg>",
      "https://evil.test/qr.png",
      "data:text/html;base64,PHNjcmlwdD4=",
    ]) {
      const rejectedHtml = renderToStaticMarkup(
        createElement(AdminEvolutionApiCard, {
          initialView: basePairing,
          initialQrCode: maliciousQr,
        }),
      );
      expect(rejectedHtml).not.toContain("<img");
      expect(rejectedHtml).toContain("QR Code inválido ou em formato não suportado");
      expect(rejectedHtml).toContain("Gerar QR Code");
    }
  });

  it("exibe ação Abrir WhatsApp Web sem estado de erro quando a Evolution exige passkey", () => {
    const basePairing = {
      state: "pairing" as const,
      organizationId: "org-1",
      instanceName: "om-igreja-pcm",
      connectionStatus: "disconnected",
      connectedPhone: null,
      connectedProfileName: null,
      lastError: null,
      isActive: true,
    };

    const html = renderToStaticMarkup(
      createElement(AdminEvolutionApiCard, {
        initialView: basePairing,
        initialPasskeyStage: "waiting_browser",
        initialPasskeyOpenUrl: "https://web.whatsapp.com/passkey-login?id=1",
      }),
    );

    expect(html).toContain("Autenticação por passkey necessária");
    expect(html).toContain("waiting_browser");
    expect(html).toContain("Abrir WhatsApp Web");
    expect(html).toContain('href="https://web.whatsapp.com/passkey-login?id=1"');
    expect(html).not.toContain("QR Code inválido");

    const unsafeHtml = renderToStaticMarkup(
      createElement(AdminEvolutionApiCard, {
        initialView: basePairing,
        initialPasskeyStage: "waiting_browser",
        initialPasskeyOpenUrl: "javascript:alert(1)",
      }),
    );
    expect(unsafeHtml).toContain("Autenticação por passkey necessária");
    expect(unsafeHtml).not.toContain("javascript:alert(1)");
    expect(unsafeHtml).not.toContain("Abrir WhatsApp Web");

    for (const hostileUrl of [
      "https://evil.test/passkey",
      "https://evil-whatsapp.com/passkey",
      "https://web.whatsapp.com.evil.test/passkey",
      "https://user@web.whatsapp.com/passkey",
      "http://web.whatsapp.com/passkey",
      "https://web.whatsapp.com:444/passkey",
    ]) {
      const hostileHtml = renderToStaticMarkup(
        createElement(AdminEvolutionApiCard, {
          initialView: basePairing,
          initialPasskeyStage: "waiting_browser",
          initialPasskeyOpenUrl: hostileUrl,
        }),
      );
      expect(hostileHtml).not.toContain(hostileUrl);
      expect(hostileHtml).not.toContain("Abrir WhatsApp Web");
    }
  });
});

describe("UserMenuDrawer — entrada discreta para Super Admin", () => {
  const baseUser = {
    name: "Claudio",
    email: "claudio@igreja.org",
    image: null,
  };

  it("oculta o link Painel da Plataforma para usuários comuns", () => {
    const html = renderToStaticMarkup(
      createElement(UserMenuDrawer, {
        user: baseUser,
        role: "admin",
        organizationName: "Igreja PCM",
        isSuperAdmin: false,
      }),
    );

    expect(html).not.toContain("Painel da Plataforma");
    expect(html).not.toContain('href="/platform"');
  });

  it("exibe o link Painel da Plataforma (/platform) apenas quando isSuperAdmin é true", () => {
    const html = renderToStaticMarkup(
      createElement(UserMenuDrawer, {
        user: baseUser,
        role: "admin",
        organizationName: "Igreja PCM",
        isSuperAdmin: true,
      }),
    );

    expect(html).toContain("Painel da Plataforma");
    expect(html).toContain('href="/platform"');
  });
});
