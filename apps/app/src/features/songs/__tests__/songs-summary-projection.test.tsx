import { describe, expect, it, mock } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Fragment, createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { SongSummaryWithUsage, SongWithDetails } from "@/lib/songs";

const passthrough = ({ children }: { children?: ReactNode }) =>
  createElement(Fragment, null, children);

let mockedSongQueryResult: {
  data?: { song: Partial<SongWithDetails> };
  isPending: boolean;
  isError: boolean;
  refetch: () => Promise<void>;
} = {
  data: undefined,
  isPending: false,
  isError: false,
  refetch: async () => undefined,
};
let lastRequestedSongId: string | null = null;

mock.module("@tanstack/react-query", () => ({
  keepPreviousData: undefined,
  queryOptions: (options: unknown) => options,
  useMutation: () => ({ mutateAsync: async () => undefined, isPending: false }),
  useQuery: () => ({
    data: undefined,
    isPending: false,
    isError: false,
    refetch: async () => undefined,
  }),
  useQueryClient: () => ({ invalidateQueries: async () => undefined }),
}));

mock.module("@/hooks/use-songs", () => ({
  songKeys: {
    all: (scope: unknown) => ["songs", scope],
    lists: (scope: unknown) => ["songs", scope, "list"],
    detail: (scope: unknown, id: string) => ["songs", scope, "detail", id],
  },
  useSongsQuery: (options?: { initialData?: unknown }) => ({
    data: options?.initialData,
    isPending: false,
    isError: false,
  }),
  useSongQuery: (songId: string) => {
    lastRequestedSongId = songId;
    return mockedSongQueryResult;
  },
  useCreateSongMutation: () => ({
    mutateAsync: async () => undefined,
    isPending: false,
  }),
  useUpdateSongMutation: () => ({
    mutateAsync: async () => undefined,
    isPending: false,
  }),
  useDeleteSongMutation: () => ({
    mutateAsync: async () => undefined,
    isPending: false,
  }),
}));

mock.module("@/features/songs/hooks/use-song-arrangements", () => ({
  useSongArrangements: () => ({ departments: [] }),
}));

mock.module("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
mock.module("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined }),
}));
mock.module("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: passthrough,
  DropdownMenuContent: passthrough,
  DropdownMenuItem: passthrough,
  DropdownMenuSeparator: () => null,
  DropdownMenuTrigger: passthrough,
}));
mock.module("@/components/ui/drawer", () => ({
  Drawer: ({ open, children }: { open?: boolean; children?: ReactNode }) =>
    open ? createElement(Fragment, null, children) : null,
  DrawerClose: passthrough,
  DrawerContent: passthrough,
  DrawerDescription: ({ children }: { children?: ReactNode }) =>
    createElement("p", null, children),
  DrawerFooter: passthrough,
  DrawerHeader: passthrough,
  DrawerTitle: ({ children }: { children?: ReactNode }) =>
    createElement("h2", null, children),
  DrawerTrigger: passthrough,
}));
mock.module("@/components/ui/tabs", () => ({
  Tabs: passthrough,
  TabsContent: passthrough,
  TabsList: passthrough,
  TabsTrigger: ({ children }: { children?: ReactNode }) =>
    createElement("button", { type: "button" }, children),
}));

import { SongCard } from "@/features/songs/components/song-card";
import { SongQuickDrawer } from "@/features/songs/components/song-quick-drawer";
import { SongsListView } from "@/features/songs/components/songs-list-view";
import { SongsQueryScopeProvider } from "@/hooks/songs-query-scope";

const songsScope = ["org-1", "user-1", "session-1"] as const;

function makeSummarySong(
  overrides: Partial<SongSummaryWithUsage> = {},
): SongSummaryWithUsage {
  return {
    id: "song-1",
    organizationId: "org-1",
    title: "A Casa É Sua",
    artist: "Casa Worship",
    tone: "E",
    capo: 0,
    sortOrder: 0,
    bpm: 72,
    timeSignature: "4/4",
    lyrics: null,
    chords: null,
    hasLyrics: true,
    hasChords: true,
    youtubeUrl: null,
    youtubeMusicUrl: null,
    spotifyUrl: null,
    collection: "Culto de Domingo",
    tags: [],
    createdById: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    usage: {
      nextEvent: null,
      lastEvent: null,
      eventCount: 0,
      planItemCount: 0,
    },
    ...overrides,
  };
}

describe("Songs SSR summary projection & on-demand loading", () => {
  it("defines listSongsSummary with :summary cache key, SQL hasLyrics/hasChords, and null lyrics/chords", () => {
    const songsLibSource = readFileSync(
      join(import.meta.dir, "..", "..", "..", "lib", "songs.ts"),
      "utf8",
    );
    const songsPageSource = readFileSync(
      join(import.meta.dir, "..", "..", "..", "app", "(app)", "songs", "page.tsx"),
      "utf8",
    );

    expect(songsLibSource).toContain("export async function listSongsSummary");
    expect(songsLibSource).toContain(":songs:all:summary");
    expect(songsLibSource).toContain("hasLyrics:");
    expect(songsLibSource).toContain("hasChords:");
    expect(songsLibSource).toContain("lyrics: null");
    expect(songsLibSource).toContain("chords: null");
    expect(songsPageSource).toContain("listSongsSummary(organization.id)");
  });

  it("renders SongsListView and SongCard badges accurately from summary rows without lyrics/chords text", () => {
    const songs: SongSummaryWithUsage[] = [
      makeSummarySong({
        id: "song-complete",
        title: "Canção Completa",
        hasChords: true,
        hasLyrics: true,
        lyrics: null,
        chords: null,
      }),
      makeSummarySong({
        id: "song-empty",
        title: "Canção Sem Material",
        hasChords: false,
        hasLyrics: false,
        lyrics: null,
        chords: null,
      }),
    ];

    const listMarkup = renderToStaticMarkup(
      <SongsQueryScopeProvider scope={songsScope}>
        <SongsListView
          songs={songs}
          existingCollections={["Culto de Domingo"]}
          canManage={false}
        />
      </SongsQueryScopeProvider>,
    );

    expect(listMarkup).toContain("Canção Completa");
    expect(listMarkup).toContain("Canção Sem Material");
    expect(listMarkup).toContain("2 canções catalogadas");

    const completeCardMarkup = renderToStaticMarkup(
      <SongsQueryScopeProvider scope={songsScope}>
        <SongCard song={songs[0]} canManage={false} />
      </SongsQueryScopeProvider>,
    );
    expect(completeCardMarkup).toContain("Cifra disponível");
    expect(completeCardMarkup).toContain("Letra disponível");

    const emptyCardMarkup = renderToStaticMarkup(
      <SongsQueryScopeProvider scope={songsScope}>
        <SongCard song={songs[1]} canManage={false} />
      </SongsQueryScopeProvider>,
    );
    expect(emptyCardMarkup).toContain("Sem cifra cadastrada");
    expect(emptyCardMarkup).toContain("Sem letra cadastrada");
  });

  it("loads full lyrics/chords on demand in SongQuickDrawer and shows loading/error/loaded states", () => {
    const summarySong = makeSummarySong({
      id: "song-lazy",
      title: "Bondade de Deus",
      hasChords: true,
      hasLyrics: true,
      chords: null,
      lyrics: null,
    });

    // Loading state
    lastRequestedSongId = null;
    mockedSongQueryResult = {
      data: undefined,
      isPending: true,
      isError: false,
      refetch: async () => undefined,
    };
    const loadingMarkup = renderToStaticMarkup(
      <SongsQueryScopeProvider scope={songsScope}>
        <SongQuickDrawer
          song={summarySong}
          open={true}
          onOpenChange={() => undefined}
        />
      </SongsQueryScopeProvider>,
    );
    expect(lastRequestedSongId as string | null).toBe("song-lazy");
    expect(loadingMarkup).toContain("Carregando cifra e letra");

    // Error state
    mockedSongQueryResult = {
      data: undefined,
      isPending: false,
      isError: true,
      refetch: async () => undefined,
    };
    const errorMarkup = renderToStaticMarkup(
      <SongsQueryScopeProvider scope={songsScope}>
        <SongQuickDrawer
          song={summarySong}
          open={true}
          onOpenChange={() => undefined}
        />
      </SongsQueryScopeProvider>,
    );
    expect(errorMarkup).toContain(
      "Não foi possível carregar a cifra e a letra desta música.",
    );
    expect(errorMarkup).toContain("Tentar novamente");

    // Loaded state
    mockedSongQueryResult = {
      data: {
        song: {
          ...summarySong,
          chords: "[Refrão]\nG   C\nTua bondade me seguirá",
          lyrics: "Tua bondade me seguirá",
        },
      },
      isPending: false,
      isError: false,
      refetch: async () => undefined,
    };
    const loadedMarkup = renderToStaticMarkup(
      <SongsQueryScopeProvider scope={songsScope}>
        <SongQuickDrawer
          song={summarySong}
          open={true}
          onOpenChange={() => undefined}
        />
      </SongsQueryScopeProvider>,
    );
    expect(loadedMarkup).toContain("Tua bondade me seguirá");
  });

  it("gates SongFormDialog mounting in SongCard until full song is loaded so editing never overwrites text with empty strings", () => {
    const songCardSource = readFileSync(
      join(import.meta.dir, "..", "components", "song-card.tsx"),
      "utf8",
    );
    expect(songCardSource).toContain("needsFullSongForEdit");
    expect(songCardSource).toContain("isWaitingForFullSong");
    expect(songCardSource).toContain("editOpen && !isWaitingForFullSong");
    expect(songCardSource).toContain("lyrics: editableSong.lyrics ?? \"\"");
    expect(songCardSource).toContain("chords: editableSong.chords ?? \"\"");
  });
});
