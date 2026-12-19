import { describe, expect, it, mock } from "bun:test";
import { Fragment, createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DndContext } from "@dnd-kit/core";
import { SortableContext } from "@dnd-kit/sortable";

import type { SongWithUsage } from "@/lib/songs";

const passthrough = ({ children }: { children?: ReactNode }) =>
  createElement(Fragment, null, children);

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

import { SongCard } from "@/features/songs/components/song-card";
import { SongDetailHeaderActions } from "@/features/songs/components/song-detail-header-actions";
import { SongsQueryScopeProvider } from "@/hooks/songs-query-scope";

const songsScope = ["org-1", "user-1", "session-1"] as const;

const song = {
  id: "song-1",
  organizationId: "org-1",
  title: "A Casa É Sua",
  artist: "Casa Worship",
  tone: null,
  capo: 0,
  sortOrder: 0,
  bpm: null,
  timeSignature: "4/4",
  lyrics: null,
  chords: null,
  youtubeUrl: null,
  youtubeMusicUrl: null,
  spotifyUrl: null,
  collection: null,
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
} as SongWithUsage;

describe("song action visibility for repertoire readers", () => {
  it("shows the next-service action without exposing song-management actions on cards", () => {
    const markup = renderToStaticMarkup(
      <SongsQueryScopeProvider scope={songsScope}>
        {createElement(SongCard, {
          song,
          canManage: false,
          canAddToNextService: true,
        })}
      </SongsQueryScopeProvider>,
    );

    expect(markup).toContain("Adicionar ao próximo culto");
    expect(markup).not.toContain("Editar música");
    expect(markup).not.toContain("Excluir");
  });

  it("shows the next-service action when no song CRUD capability is present", () => {
    const markup = renderToStaticMarkup(
      <SongsQueryScopeProvider scope={songsScope}>
        {createElement(SongDetailHeaderActions, {
          song,
          canUpdate: false,
          canDelete: false,
          canAddToNextService: true,
        })}
      </SongsQueryScopeProvider>,
    );

    expect(markup).toContain("Adicionar ao próximo culto");
    expect(markup).not.toContain("Editar música");
    expect(markup).not.toContain("Excluir música");
  });

  it("renders an accessible 44px drag handle on sortable song cards", async () => {
    const sortableModule = await import(
      "@/features/songs/components/sortable-song-card"
    ).catch(() => null);
    const SortableSongCard = sortableModule?.SortableSongCard;
    const markup = SortableSongCard
      ? renderToStaticMarkup(
          <SongsQueryScopeProvider scope={songsScope}>
            <DndContext>
              <SortableContext items={[song.id]}>
                {createElement(SortableSongCard, {
                  song,
                  canManage: false,
                  canAddToNextService: false,
                })}
              </SortableContext>
            </DndContext>
          </SongsQueryScopeProvider>,
        )
      : "";

    expect(markup).toContain('aria-label="Reordenar A Casa É Sua"');
    expect(markup).toContain('aria-roledescription="sortable"');
    expect(markup).toContain("size-11");
  });
});
