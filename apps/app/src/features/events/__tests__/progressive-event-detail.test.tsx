import { describe, expect, it, mock } from "bun:test";
import { QueryClient, QueryClientProvider, HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { teamKey } from "../components/event-team-query";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Fragment, createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const SRC = join(import.meta.dir, "../../..");
const passthrough = ({ children }: { children?: ReactNode }) =>
  createElement(Fragment, null, children);

let replacedUrls: string[] = [];

mock.module("next/navigation", () => ({
  useRouter: () => ({
    push: () => undefined,
    replace: (url: string) => {
      replacedUrls.push(url);
    },
    refresh: () => undefined,
  }),
  redirect: () => undefined,
  notFound: () => undefined,
}));

mock.module("sonner", () => ({
  toast: {
    success: () => {},
    error: () => {},
    info: () => {},
  },
}));

mock.module("@/components/ui/tabs", () => ({
  Tabs: ({
    children,
    value,
  }: {
    children?: ReactNode;
    value?: string;
  }) => createElement("div", { "data-active-tab": value }, children),
  TabsList: ({ children }: { children?: ReactNode }) =>
    createElement("div", { role: "tablist" }, children),
  TabsTrigger: ({
    children,
    value,
  }: {
    children?: ReactNode;
    value: string;
  }) => createElement("button", { role: "tab", "data-tab": value }, children),
  TabsContent: ({
    children,
    value,
  }: {
    children?: ReactNode;
    value: string;
  }) => createElement("section", { "data-tab-panel": value }, children),
}));

mock.module("@/components/ui/dialog", () => ({
  Dialog: passthrough,
  DialogClose: passthrough,
  DialogContent: passthrough,
  DialogDescription: passthrough,
  DialogFooter: passthrough,
  DialogHeader: passthrough,
  DialogTitle: passthrough,
  DialogTrigger: passthrough,
}));

mock.module("@/components/ui/drawer", () => ({
  Drawer: passthrough,
  DrawerClose: passthrough,
  DrawerContent: passthrough,
  DrawerDescription: passthrough,
  DrawerFooter: passthrough,
  DrawerHeader: passthrough,
  DrawerNestedRoot: passthrough,
  DrawerTitle: passthrough,
  DrawerTrigger: passthrough,
}));

mock.module("@/components/ui/alert-dialog", () => ({
  AlertDialog: passthrough,
  AlertDialogAction: passthrough,
  AlertDialogCancel: passthrough,
  AlertDialogContent: passthrough,
  AlertDialogDescription: passthrough,
  AlertDialogFooter: passthrough,
  AlertDialogHeader: passthrough,
  AlertDialogMedia: passthrough,
  AlertDialogTitle: passthrough,
  AlertDialogTrigger: passthrough,
}));

mock.module("@/hooks/use-stable-is-mobile", () => ({
  useStableIsMobile: () => false,
}));

const { EventTabs, EventTeamQuery, PlanTabSkeleton, TeamsTabSkeleton } = await import(
  "@/features/events/components/event-tabs"
);
const { PlanEditor } = await import(
  "@/features/events/components/plan-editor"
);

describe("progressive event detail loading", () => {
  it("reuses EventSkeleton between loading.tsx and page.tsx", () => {
    const loadingSource = readFileSync(
      join(SRC, "app/(app)/events/[eventId]/loading.tsx"),
      "utf8",
    );
    const pageSource = readFileSync(
      join(SRC, "app/(app)/events/[eventId]/page.tsx"),
      "utf8",
    );

    expect(loadingSource).toContain('variant="detail"');
    expect(loadingSource).toContain("Carregando detalhes do evento");
    expect(pageSource).toContain('import EventSkeleton from "./loading"');
    expect(pageSource).toContain("<Suspense fallback={<EventSkeleton />}>");
  });

  it("streams header before actions and splits active vs inactive tabs without upfront people/songs for services", () => {
    const pageSource = readFileSync(
      join(SRC, "app/(app)/events/[eventId]/page.tsx"),
      "utf8",
    );

    expect(pageSource).toContain("getEventDetailHeader");
    expect(pageSource).toContain("<EventHeaderActions");
    expect(pageSource).toContain("<EventPlanSection");
    expect(pageSource).toContain("<EventTeamsSection");
    expect(pageSource).toContain('defaultTab === "order" ? (');
    expect(pageSource).toContain('defaultTab === "teams" ? (');
    expect(pageSource).not.toContain("listPeopleSummary");

    // In EventPlanSection, PlanEditor is rendered without upfront people or songs
    const planSectionStart = pageSource.indexOf("async function EventPlanSection(");
    const planSectionEnd = pageSource.indexOf("async function EventTeamsSection(");
    const planSectionSource = pageSource.slice(planSectionStart, planSectionEnd);
    expect(planSectionSource).not.toContain("listSongs");
    expect(planSectionSource).not.toContain("people=");
    expect(planSectionSource).not.toContain("songs=");

    // Rehearsal behavior is preserved
    expect(pageSource).toContain("<RehearsalPanel");
    expect(pageSource).toContain("event.hasStageSongs");
  });

  it("EventTabs renders active plan slot and TeamsTabSkeleton fallback when teams is deferred", () => {
    replacedUrls = [];
    const markup = renderToStaticMarkup(
      createElement(EventTabs, {
        defaultTab: "order",
        eventId: "event-1",
        planItemsCount: 3,
        totalFunctions: 4,
        coveredFunctions: 2,
        plan: createElement("div", null, "Conteúdo do cronograma"),
        teams: null,
      }),
    );

    expect(markup).toContain("Conteúdo do cronograma");
    expect(markup).toContain("Carregando escala e equipes");
    expect(markup).toContain("2/4");
    expect(markup).toContain(">3<");
    expect(replacedUrls).toEqual([]);
  });

  it("EventTabs renders PlanTabSkeleton fallback when teams tab is active", () => {
    const markup = renderToStaticMarkup(
      createElement(EventTabs, {
        defaultTab: "teams",
        eventId: "event-1",
        planItemsCount: 2,
        totalFunctions: 3,
        coveredFunctions: 3,
        plan: null,
        teams: createElement("div", null, "Equipes carregadas"),
      }),
    );

    expect(markup).toContain("Equipes carregadas");
    expect(markup).toContain("Carregando cronograma do culto");
    expect(markup).toContain("3/3");
  });

  it("PlanTabSkeleton and TeamsTabSkeleton avoid literal hex colors", () => {
    const tabsSource = readFileSync(
      join(SRC, "features/events/components/event-tabs.tsx"),
      "utf8",
    );
    expect(tabsSource).not.toMatch(/#[0-9a-fA-F]{6}\b/);

    const planSkeletonMarkup = renderToStaticMarkup(
      createElement(PlanTabSkeleton),
    );
    const teamsSkeletonMarkup = renderToStaticMarkup(
      createElement(TeamsTabSkeleton),
    );
    expect(planSkeletonMarkup).toContain('aria-busy="true"');
    expect(teamsSkeletonMarkup).toContain('aria-busy="true"');
  });

  it("PlanEditor avoids rendering PlanItemDialog and catalog controls in read-only mode", () => {
    const markup = renderToStaticMarkup(
      createElement(PlanEditor, {
        eventId: "event-1",
        eventTitle: "Culto de Domingo",
        startsAt: new Date("2026-12-20T19:00:00Z"),
        endsAt: new Date("2026-12-20T21:00:00Z"),
        planItems: [
          {
            id: "item-1",
            eventId: "event-1",
            sectionId: null,
            type: "item",
            title: "Oração inicial",
            description: null,
            durationSeconds: 300,
            order: 0,
            personId: "person-1",
            customResponsible: null,
            songId: null,
            person: {
              id: "person-1",
              name: "Pr. Lucas",
              avatarUrl: null,
            },
            song: null,
          },
        ],
        canManage: false,
      }),
    );

    expect(markup).toContain("Oração inicial");
    expect(markup).toContain("Pr. Lucas");
    expect(markup).toContain("Baixar PDF");
    expect(markup).not.toContain("Adicionar Item");
    expect(markup).not.toContain("Adicionar Seção");
    expect(markup).not.toContain("Editar Cronograma");
  });

  it("usePlanCatalog defers loading until ensureLoaded() and skips read-only / header-only usage", () => {
    const catalogSource = readFileSync(
      join(SRC, "features/events/components/plan-editor/use-plan-catalog.ts"),
      "utf8",
    );
    const dialogSource = readFileSync(
      join(SRC, "features/events/components/plan-item-dialog.tsx"),
      "utf8",
    );

    expect(catalogSource).toContain("listPeopleV1");
    expect(catalogSource).toContain("listSongsV1");
    expect(catalogSource).toContain("listSongUsageV1");
    expect(catalogSource).toContain("if (!canManage");
    expect(dialogSource).toContain("if (isOpen && !isHeader)");
    expect(dialogSource).toContain("ensureCatalogLoaded()");
    expect(dialogSource).toContain("Carregando músicas do repertório...");
    expect(dialogSource).toContain("Tentar novamente");
  });

  it("resets create fields and refreshes the song catalog without racing active requests", () => {
    const catalogSource = readFileSync(
      join(SRC, "features/events/components/plan-editor/use-plan-catalog.ts"),
      "utf8",
    );
    const dialogSource = readFileSync(
      join(SRC, "features/events/components/plan-item-dialog.tsx"),
      "utf8",
    );
    const songsHookSource = readFileSync(join(SRC, "hooks/use-songs.ts"), "utf8");
    expect(dialogSource).toContain('mode === "create-item"');
    expect(dialogSource).toContain('setSelectedSongId("none")');
    expect(dialogSource).toContain('setDurationInput("5:00")');
    expect(dialogSource).toContain('key={formInstance}');
    expect(catalogSource).toContain('openministry:song-catalog-invalidated');
    expect(catalogSource).toContain('if (catalogUsedRef.current) loadSongs(true)');
    expect(catalogSource).toContain("Date.now() - songsLoadedAtRef.current >= SONGS_REVALIDATE_AFTER_MS");
    expect(catalogSource).toContain("loadSongs(songsInvalidatedRef.current || stale)");
    expect(catalogSource).toContain("if (songsInvalidatedRef.current) refreshSongs(true)");
    expect(catalogSource).toContain("hasFetchedSongs ? fetchedSongs");
    expect(catalogSource).not.toContain("createdSongs");
    expect(catalogSource).toContain("songsInFlightRef.current ||");
    expect(songsHookSource).toContain('new Event("openministry:song-catalog-invalidated")');
    expect(songsHookSource).not.toContain('new CustomEvent("openministry:song-created"');
  });

  it("inserts a newly persisted plan item into the editor before route refresh", () => {
    const editorSource = readFileSync(
      join(SRC, "features/events/components/plan-editor/use-plan-editor.ts"),
      "utf8",
    );
    expect(editorSource).toContain("const existingItem = items.find");
    expect(editorSource).toContain("id: savedItem.id!");
    expect(editorSource).toContain("setItems((prev) => [");
  });
});

it("renders a direct team link from server data and isolates other sessions", () => {
  const server = new QueryClient();
  const scope = ["church", "user", "session"] as const;
  server.setQueryData(teamKey(scope, "event"), {
    currentUserId: "user", isAdmin: false, departments: [], assignments: [],
    unavailablePeopleMap: {},
  });
  const render = (session: string) => {
    const client = new QueryClient();
    return renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <HydrationBoundary state={dehydrate(server)}>
          <EventTeamQuery scope={["church", "user", session]} eventId="event" />
        </HydrationBoundary>
      </QueryClientProvider>,
    );
  };
  expect(render("session")).toContain("Nenhum departamento atuando");
  expect(render("other")).toContain("Carregando escala e equipes");
  server.clear();
});
