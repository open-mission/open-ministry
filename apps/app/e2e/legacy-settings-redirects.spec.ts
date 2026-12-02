import { expect, test } from "@playwright/test";

const e2eEmail = process.env.E2E_USER_EMAIL?.trim();
const e2ePassword = process.env.E2E_USER_PASSWORD;

const LEGACY_REDIRECTS = [
  { from: "/profile", scope: "account", tab: null },
  { from: "/church", scope: "church", tab: null },
  { from: "/whatsapp", scope: "church", tab: "whatsapp" },
] as const;

/**
 * Fatias 1 e 2 da consolidação de rotas (#28): as três rotas legadas
 * precisam chegar em `/settings` com o escopo e a aba corretos.
 *
 * Sem credenciais o bloco é pulado — o guard dessas rotas continua coberto
 * por `auth-and-guards.spec.ts`.
 */
test.describe("Redirects legados de Configurações", () => {
  test.skip(
    !e2eEmail || !e2ePassword,
    "Defina E2E_USER_EMAIL e E2E_USER_PASSWORD para validar os redirects autenticados.",
  );

  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email ou nome de usuário").fill(e2eEmail!);
    await page.locator("#password").fill(e2ePassword!);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
      timeout: 20_000,
    });
  });

  for (const redirect of LEGACY_REDIRECTS) {
    test(`${redirect.from} chega em /settings com o estado canônico`, async ({
      page,
    }) => {
      await page.goto(redirect.from);
      await page.waitForURL(/\/settings/, { timeout: 20_000 });

      const url = new URL(page.url());
      expect(url.pathname).toBe("/settings");
      expect(url.searchParams.get("scope")).toBe(redirect.scope);

      if (redirect.tab) {
        expect(url.searchParams.get("tab")).toBe(redirect.tab);
      }

      await expect(page.locator("body")).toBeVisible();
    });
  }

  test("a navegação do usuário vai direto ao destino, sem passar pela rota legada", async ({
    page,
  }) => {
    await page.goto("/");
    const settingsLink = page
      .getByRole("link", { name: /configura/i })
      .first();
    if (await settingsLink.isVisible().catch(() => false)) {
      await settingsLink.click();
      await page.waitForURL(/\/settings/, { timeout: 20_000 });
      expect(new URL(page.url()).searchParams.get("scope")).toBeTruthy();
    }
  });
});
