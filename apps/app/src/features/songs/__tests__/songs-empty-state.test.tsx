import { describe, expect, it, mock } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SongsQueryScopeProvider } from "@/hooks/songs-query-scope";

const songsScope = ["org-1", "user-1", "session-1"] as const;

mock.module("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined, refresh: () => undefined }),
  usePathname: () => "/songs",
  useSearchParams: () => new URLSearchParams(),
  redirect: () => undefined,
}));

const { SongsEmptyState } = await import(
  "@/features/songs/components/songs-list/songs-empty-state"
);

function renderEmpty(props: {
  hasSongs?: boolean;
  canManage?: boolean;
  hasActiveFilters?: boolean;
  searchTerm?: string;
  toneLabel?: string | null;
}) {
  const tree = (
    <QueryClientProvider client={new QueryClient()}>
      <SongsQueryScopeProvider scope={songsScope}>
        {createElement(SongsEmptyState, {
          hasSongs: props.hasSongs ?? false,
          canManage: props.canManage ?? true,
          existingCollections: [],
          hasActiveFilters: props.hasActiveFilters ?? false,
          onClearFilters: () => undefined,
          searchTerm: props.searchTerm ?? "",
          toneLabel: props.toneLabel ?? null,
        })}
      </SongsQueryScopeProvider>
    </QueryClientProvider>
  ) as ReactNode;

  return renderToStaticMarkup(tree);
}

describe("ST.4 — repertório vazio", () => {
  it("usa a copy do quadro e as duas ações", () => {
    const markup = renderEmpty({});

    expect(markup).toContain("Seu repertório ainda está vazio");
    expect(markup).toContain(
      "Importe uma cifra por link ou cadastre a primeira música",
    );
    expect(markup).toContain("Importar música");
    expect(markup).toContain("Cadastrar manual");
  });

  it("serve a arte por next/image com tamanho fixo e alt vazio", () => {
    const markup = renderEmpty({});

    expect(markup).toContain('data-slot="standard-empty-illustration"');

    // O `next/image` pode estar mockado por outro arquivo de teste; a fonte
    // garante o tamanho fixo, o alt vazio e o caminho do arquivo.
    const source = readFileSync(
      join(import.meta.dir, "../components/songs-list/songs-empty-state.tsx"),
      "utf8",
    );
    expect(source).toContain('src="/onboarding/worship.jpg"');
    expect(source).toContain("width={148}");
    expect(source).toContain("height={96}");
    expect(source).toContain('alt=""');
    expect(source).toContain('src="/onboarding/scheduling.jpg"');
  });

  it("esconde as ações de quem não gerencia o repertório", () => {
    const markup = renderEmpty({ canManage: false });

    expect(markup).toContain("Seu repertório ainda está vazio");
    expect(markup).not.toContain("Importar música");
    expect(markup).not.toContain("Cadastrar manual");
  });
});

describe("ST.4 — busca sem resultado", () => {
  it("cita o termo buscado e o filtro de tom", () => {
    const markup = renderEmpty({
      hasSongs: true,
      hasActiveFilters: true,
      searchTerm: "harpa cristã 526",
      toneLabel: "Bb",
    });

    expect(markup).toContain(
      'Nenhuma música encontrada para &quot;harpa cristã 526&quot;',
    );
    expect(markup).toContain("remova o filtro de tom Bb ativo");
    expect(markup).toContain("Limpar busca e filtros");
  });

  it("cai para a copy genérica quando não há termo digitado", () => {
    const markup = renderEmpty({ hasSongs: true, hasActiveFilters: true });

    expect(markup).toContain("Nenhuma música encontrada");
    expect(markup).not.toContain("encontrada para");
    expect(markup).toContain("remova os filtros ativos");
  });

  it("não oferece limpar quando não há filtro ativo", () => {
    const markup = renderEmpty({ hasSongs: true, hasActiveFilters: false });

    expect(markup).not.toContain("Limpar busca e filtros");
  });
});

describe("ST.4 — checklist de primeiro acesso", () => {
  it("aceita arte decorativa sem quebrar a lista de passos", async () => {
    const { OnboardingChecklistCard } = await import("@/components/ui/empty-state");

    const markup = renderToStaticMarkup(
      createElement(OnboardingChecklistCard, {
        badge: "Primeiro acesso · Igreja nova",
        title: "Bem-vindo à casa da Igreja Esperança",
        description:
          "Sua igreja está pronta. Em 3 passos rápidos você já consegue montar a primeira escala de domingo:",
        steps: [
          { id: "1", label: "1. Departamentos iniciais criados (4)", done: true },
          {
            id: "2",
            label: "2. Convidar primeiros voluntários",
            done: false,
            action: createElement("a", { href: "/members" }, "Convidar →"),
          },
          {
            id: "3",
            label: "3. Agendar o primeiro culto e escala",
            done: false,
            action: createElement("a", { href: "/events" }, "Criar culto →"),
          },
        ],
        illustration: createElement("img", {
          src: "/onboarding/hero.jpg",
          alt: "",
          width: 200,
          height: 120,
        }),
        footerAction: createElement("button", null, "Agendar primeiro culto"),
      }),
    );

    expect(markup).toContain("Bem-vindo à casa da Igreja Esperança");
    expect(markup).toContain("Departamentos iniciais criados (4)");
    expect(markup).toContain("Feito");
    expect(markup).toContain("Convidar →");
    expect(markup).toContain("Criar culto →");
    expect(markup).toContain("Agendar primeiro culto");
    expect(markup).toContain('data-slot="onboarding-illustration"');
    expect(markup).toContain("/onboarding/hero.jpg");
  });
});
