import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  CANONICAL_V2_ROUTES,
  getCanonicalRoutesBySection,
  LEGACY_ROUTE_REDIRECTS,
  resolveCanonicalRoute,
} from "@/components/app/route-consolidation";
import {
  OnboardingChecklistCard,
  StandardEmptyState,
} from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { UNDO_TOAST_DURATION_MS } from "@/components/ui/feedback-toast";
import {
  LoadingButton,
  PageSkeleton,
  RefreshIndicator,
  SlowOperationNotice,
} from "@/components/ui/loading-state";
import {
  CollaborativeConflictBanner,
  ExpiredLinkState,
  OfflineStatusBanner,
} from "@/components/ui/resilience-state";
import {
  LAYOUT_METRICS,
  MICROSTATE_CLASSES,
  SANTUARIO_TOKENS,
} from "@openministry/ui/tokens/santuario-editorial";

describe("Onda F0 — Santuário Editorial tokens & canonical 236px shell", () => {
  it("exports canonical light/dark tokens and 236px sidebar metrics", () => {
    expect(SANTUARIO_TOKENS.light.background).toBe("#FBF9F5");
    expect(SANTUARIO_TOKENS.light.sidebar).toBe("#F4F1EA");
    expect(SANTUARIO_TOKENS.light.gold).toBe("#D4A843");
    expect(SANTUARIO_TOKENS.dark.background).toBe("#0F1413");
    expect(LAYOUT_METRICS.sidebarExpandedWidthPx).toBe(236);
    expect(LAYOUT_METRICS.sidebarExpandedWidthCss).toBe("14.75rem");
    expect(LAYOUT_METRICS.mobileMinTouchTargetPx).toBeGreaterThanOrEqual(44);
    expect(LAYOUT_METRICS.minInterfaceFontSizePx).toBeGreaterThanOrEqual(11);
    expect(MICROSTATE_CLASSES.focusRing).toContain("focus-visible:ring-2");
  });

  it("uses 264px (16.5rem) desktop sidebar width in (app)/layout.tsx and 56px collapsed rail in packages/ui", async () => {
    const sidebarSource = await Bun.file(
      new URL(
        "../../../../../../packages/ui/src/components/sidebar.tsx",
        import.meta.url,
      ),
    ).text();
    const layoutSource = await Bun.file(
      new URL("../../../app/(app)/layout.tsx", import.meta.url),
    ).text();

    expect(sidebarSource).toContain('SIDEBAR_WIDTH_ICON = "3.5rem"');
    expect(layoutSource).toContain('"--sidebar-width": "16.5rem"');
    expect(layoutSource).toContain("w-[264px]");
  });

  it("maps the 24 -> 15 route consolidation across Hoje, Ministério and Organização", () => {
    expect(CANONICAL_V2_ROUTES.length).toBeGreaterThanOrEqual(11);
    expect(getCanonicalRoutesBySection("Hoje").map((r) => r.href)).toEqual([
      "/",
      "/tasks",
      "/bible",
    ]);
    expect(
      getCanonicalRoutesBySection("Ministério").map((r) => r.href),
    ).toContain("/departments");
    expect(
      getCanonicalRoutesBySection("Organização").map((r) => r.href),
    ).toEqual(["/settings", "/jobs"]);

    expect(LEGACY_ROUTE_REDIRECTS["/church"]).toBe("/settings?scope=church");
    expect(resolveCanonicalRoute("/church")).toBe("/settings?scope=church");
    expect(resolveCanonicalRoute("/dashboard/profile")).toBe(
      "/settings?scope=account",
    );
    expect(resolveCanonicalRoute("/events")).toBe("/calendar");
    expect(resolveCanonicalRoute("/birthdays")).toBe("/members?tab=birthdays");
    expect(resolveCanonicalRoute("/rehearsals")).toBe(
      "/departments?tab=rehearsals",
    );
    expect(resolveCanonicalRoute("/songs")).toBe("/songs");
  });
});

describe("Onda F0 — Global State Components (ST.1–ST.6)", () => {
  it("ST.1 renders zero-shift skeletons, refresh pill, slow notice and stable-width loading button", () => {
    const desktopSkeleton = renderToStaticMarkup(
      createElement(PageSkeleton, { variant: "desktop-overview" }),
    );
    const mobileSkeleton = renderToStaticMarkup(
      createElement(PageSkeleton, { variant: "mobile-home" }),
    );
    const refresh = renderToStaticMarkup(
      createElement(RefreshIndicator, { label: "Atualizando escalas…" }),
    );
    const slow = renderToStaticMarkup(createElement(SlowOperationNotice));
    const loadingBtn = renderToStaticMarkup(
      createElement(
        LoadingButton,
        { loading: true, loadingLabel: "Salvando…" },
        "Salvar alterações",
      ),
    );

    expect(desktopSkeleton).toContain('aria-busy="true"');
    expect(mobileSkeleton).toContain('aria-busy="true"');
    expect(refresh).toContain("Atualizando escalas…");
    expect(slow).toContain("Ainda trabalhando");
    expect(loadingBtn).toContain("Salvando…");
    expect(loadingBtn).toContain("invisible");
    expect(loadingBtn).toContain("disabled");
  });

  it("ST.2 renders 500, 404 and 403 ErrorState variants with honest copy", () => {
    const err500 = renderToStaticMarkup(
      createElement(ErrorState, { variant: "server" }),
    );
    const err404 = renderToStaticMarkup(
      createElement(ErrorState, { variant: "not-found" }),
    );
    const err403 = renderToStaticMarkup(
      createElement(ErrorState, { variant: "forbidden" }),
    );

    expect(err500).toContain("500");
    expect(err500).toContain("Não foi possível carregar agora");
    expect(err404).toContain("404");
    expect(err404).toContain("Esta página não está por aqui");
    expect(err403).toContain("403");
    expect(err403).toContain("Área exclusiva da liderança");
  });

  it("ST.3 & ST.5 render OfflineStatusBanner, ExpiredLinkState and CollaborativeConflictBanner", () => {
    const offlineStage = renderToStaticMarkup(
      createElement(OfflineStatusBanner, {
        tone: "stage",
        lastSyncedAt: "19:02",
        queuedCount: 1,
      }),
    );
    const expiredInvite = renderToStaticMarkup(
      createElement(ExpiredLinkState, { variant: "invitation" }),
    );
    const expiredShare = renderToStaticMarkup(
      createElement(ExpiredLinkState, { variant: "share" }),
    );
    const conflict = renderToStaticMarkup(
      createElement(CollaborativeConflictBanner, {
        variant: "changed",
        title: "Ana Paula atualizou o cronograma às 19:14",
        description: "2 momentos foram alterados.",
      }),
    );

    expect(offlineStage).toContain('data-tone="stage"');
    expect(offlineStage).toContain("19:02");
    expect(offlineStage).toContain("1 alteração na fila");
    expect(expiredInvite).toContain("Convite expirado");
    expect(expiredShare).toContain("Cronograma indisponível");
    expect(conflict).toContain("Ana Paula atualizou o cronograma");
  });

  it("ST.4 & ST.6 render StandardEmptyState, OnboardingChecklistCard and 8s undo duration", () => {
    const empty = renderToStaticMarkup(
      createElement(StandardEmptyState, {
        variant: "filtered",
        title: "Nenhuma música encontrada",
        description: "Limpe o filtro de tom para ver todo o catálogo.",
      }),
    );
    const checklist = renderToStaticMarkup(
      createElement(OnboardingChecklistCard, {
        title: "Bem-vindo à Igreja Esperança",
        steps: [
          { id: "1", label: "Departamentos iniciais", done: true },
          { id: "2", label: "Convidar voluntários", done: false },
        ],
      }),
    );

    expect(empty).toContain('data-variant="filtered"');
    expect(empty).toContain("Nenhuma música encontrada");
    expect(checklist).toContain("Feito");
    expect(checklist).toContain("Convidar voluntários");
    expect(UNDO_TOAST_DURATION_MS).toBe(8000);
  });
});
