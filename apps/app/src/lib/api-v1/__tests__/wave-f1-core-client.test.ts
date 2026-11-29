import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { AuthShell } from "@/components/auth/auth-shell";
import { LEGACY_ROUTE_REDIRECTS } from "@/components/app/route-consolidation";
import {
  ApiV1Error,
  apiV1Request,
  getApiV1ErrorMessage,
} from "@/lib/api-v1/client";
import {
  acceptInvitationV1,
  getSettingsV1,
  submitOnboardingProfileV1,
  switchOrganizationV1,
  toggleModuleV1,
  updateChurchSettingsV1,
  updateUserPreferencesV1,
} from "@/lib/api-v1/core-endpoints";

function mockFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
) {
  return handler as unknown as typeof fetch;
}

describe("Onda F1 — Typed API v1 client (Auth, Onboarding & Settings)", () => {
  it("always sends credentials: include and parses { data } envelope", async () => {
    let capturedInit: RequestInit | undefined;
    let capturedUrl = "";

    const res = await getSettingsV1({
      fetchImpl: mockFetch((url, init) => {
        capturedUrl = url;
        capturedInit = init;
        return new Response(
          JSON.stringify({
            data: {
              church: { id: "org-1", name: "Igreja Esperança", slug: "igreja-esperanca" },
              profile: { userId: "u-1", email: "ana@igreja.org" },
              preferences: {
                theme: "light",
                locale: "pt-BR",
                emailNotifications: true,
                whatsappNotifications: true,
              },
              modules: [{ key: "music", enabled: true }],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    });

    expect(capturedUrl).toBe("/api/v1/settings");
    expect(capturedInit?.credentials).toBe("include");
    expect(capturedInit?.method).toBe("GET");
    expect(res.data.church?.name).toBe("Igreja Esperança");
  });

  it("POST /api/v1/invitations/{id}/accept sends NO email and NO body", async () => {
    let capturedUrl = "";
    let capturedBody: unknown = "unset";

    const res = await acceptInvitationV1("inv-123", {
      fetchImpl: mockFetch((url, init) => {
        capturedUrl = url;
        capturedBody = init?.body;
        return new Response(
          JSON.stringify({
            data: { invitationId: "inv-123", organizationId: "org-1" },
          }),
          { status: 200 },
        );
      }),
    });

    expect(capturedUrl).toBe("/api/v1/invitations/inv-123/accept");
    expect(capturedBody).toBeUndefined();
    expect(res.data.organizationId).toBe("org-1");
  });

  it("maps DomainError envelope into ApiV1Error with friendly pt-BR messages", async () => {
    await expect(
      apiV1Request("/invitations/inv-old/accept", {
        method: "POST",
        fetchImpl: mockFetch(
          () =>
            new Response(
              JSON.stringify({
                error: {
                  code: "EXPIRED",
                  message: "Invitation expired",
                  requestId: "req-42",
                },
              }),
              { status: 410 },
            ),
        ),
      }),
    ).rejects.toMatchObject({
      name: "ApiV1Error",
      code: "EXPIRED",
      status: 410,
      requestId: "req-42",
    });

    const expiredMsg = getApiV1ErrorMessage(
      new ApiV1Error({ code: "EXPIRED", message: "expired", status: 410 }),
    );
    const forbiddenMsg = getApiV1ErrorMessage(
      new ApiV1Error({ code: "FORBIDDEN", message: "denied", status: 403 }),
    );
    expect(expiredMsg).toContain("expirou");
    expect(forbiddenMsg).toContain("permissão");
  });

  it("wires onboarding, context switch, church settings, preferences and module toggles to v1 routes", async () => {
    const calls: Array<{ url: string; method?: string; body?: string }> = [];
    const fetcher = mockFetch((url, init) => {
      calls.push({
        url,
        method: init?.method,
        body: typeof init?.body === "string" ? init.body : undefined,
      });
      return new Response(JSON.stringify({ data: { ok: true } }), { status: 200 });
    });

    await switchOrganizationV1("org-9", { fetchImpl: fetcher });
    await submitOnboardingProfileV1(
      { phone: "(11) 99999-8888", birthday: "1995-05-12" },
      { fetchImpl: fetcher },
    );
    await updateChurchSettingsV1(
      { name: "Igreja Esperança", slug: "igreja-esperanca" },
      { fetchImpl: fetcher },
    );
    await updateUserPreferencesV1(
      {
        theme: "light",
        locale: "pt-BR",
        emailNotifications: true,
        whatsappNotifications: false,
      },
      { fetchImpl: fetcher },
    );
    await toggleModuleV1("music", true, { fetchImpl: fetcher });

    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "POST /api/v1/me/context",
      "POST /api/v1/onboarding/profile",
      "PATCH /api/v1/settings/church",
      "PATCH /api/v1/settings/preferences",
      "PATCH /api/v1/settings/modules/music",
    ]);
  });
});

describe("Onda F1 — AuthShell Santuário Editorial & F1 redirects", () => {
  it("renders AuthShell with deep pine editorial panel, gold brand mark and mobile pine header", () => {
    const markup = renderToStaticMarkup(
      createElement(AuthShell, null, createElement("div", null, "Conteúdo")),
    );

    expect(markup).toContain("bg-editorial-pine-dark");
    expect(markup).toContain("bg-editorial-gold");
    expect(markup).toContain("Organize cultos, escalas e equipes com leveza");
    expect(markup).toContain("Santuário Editorial");
  });

  it("redirects /church, /profile and /whatsapp to /settings via LEGACY_ROUTE_REDIRECTS", async () => {
    const [churchSrc, profileSrc, whatsappSrc] = await Promise.all([
      Bun.file(new URL("../../../app/(app)/church/page.tsx", import.meta.url)).text(),
      Bun.file(new URL("../../../app/(app)/profile/page.tsx", import.meta.url)).text(),
      Bun.file(new URL("../../../app/(app)/whatsapp/page.tsx", import.meta.url)).text(),
    ]);

    expect(churchSrc).toContain("LEGACY_ROUTE_REDIRECTS");
    expect(churchSrc).toContain("redirect(");
    expect(profileSrc).toContain("LEGACY_ROUTE_REDIRECTS");
    expect(profileSrc).toContain("redirect(");
    expect(whatsappSrc).toContain("LEGACY_ROUTE_REDIRECTS");
    expect(whatsappSrc).toContain("redirect(");
    expect(LEGACY_ROUTE_REDIRECTS["/whatsapp"]).toBe(
      "/settings?scope=church&tab=whatsapp",
    );
  });
});
