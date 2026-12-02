import { expect, test } from "@playwright/test";

const e2eEmail = process.env.E2E_USER_EMAIL?.trim();
const e2ePassword = process.env.E2E_USER_PASSWORD;

const PILLAR_ROUTES = [
  "/",
  "/calendar",
  "/schedules",
  "/songs",
  "/members",
  "/announcements",
  "/bible",
];

/**
 * Aceite da #28: o trilho recolhido (collapsible="icon", 56px) precisa
 * funcionar nas rotas principais, além do estado expandido.
 *
 * Sem E2E_USER_EMAIL/E2E_USER_PASSWORD o bloco autenticado é pulado; os
 * guards continuam cobertos aqui e em auth-and-guards.spec.ts.
 */
test.describe("Trilho recolhido da sidebar (56px)", () => {
  test("rotas protegidas continuam redirecionando para o login", async ({
    page,
  }) => {
    for (const route of ["/calendar", "/schedules", "/bible"]) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test.skip(
    !e2eEmail || !e2ePassword,
    "Defina E2E_USER_EMAIL e E2E_USER_PASSWORD para validar a sidebar autenticada.",
  );

  test("recolhe para 56px, expande para 264px e navega nos 6 domínios", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email ou nome de usuário").fill(e2eEmail!);
    await page.locator("#password").fill(e2ePassword!);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
      timeout: 20_000,
    });

    const sidebar = page.locator('[data-slot="sidebar"][data-state]').first();
    await expect(sidebar).toHaveAttribute("data-state", "expanded");

    const expandedBox = await sidebar.boundingBox();
    expect(expandedBox?.width ?? 0).toBeGreaterThanOrEqual(255);

    await page
      .locator('[data-sidebar="trigger"]')
      .first()
      .click();
    await expect(sidebar).toHaveAttribute("data-state", "collapsed");

    const collapsedBox = await sidebar.boundingBox();
    expect(Math.round(collapsedBox?.width ?? 0)).toBe(56);

    for (const route of PILLAR_ROUTES) {
      await page.goto(route);
      await expect(page.locator("body")).toBeVisible();
      await expect(sidebar).toHaveAttribute("data-state", "collapsed");
    }

    const bibleLink = page.getByRole("link", { name: /Bíblia/i }).first();
    await expect(bibleLink).toBeVisible();

    await page
      .locator('[data-sidebar="trigger"]')
      .first()
      .click();
    await expect(sidebar).toHaveAttribute("data-state", "expanded");
    const restoredBox = await sidebar.boundingBox();
    expect(restoredBox?.width ?? 0).toBeGreaterThanOrEqual(255);
  });
});
