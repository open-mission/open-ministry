"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ExternalLinkIcon,
  FileMusicIcon,
  FileTextIcon,
  HeadphonesIcon,
  Music2Icon,
  SearchIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSongArrangements } from "@/features/songs/hooks/use-song-arrangements";
import { useSongQuery } from "@/hooks/use-songs";
import { isStreamingSearchUrl } from "@/lib/music/lyrics-service";
import { ChordsViewer } from "./chords-viewer";
import { DepartmentArrangementPicker } from "./department-arrangement-picker";
import { getStreamingLinks, streamingLinkLabel } from "./song-streaming-links";
import { SongLyricsViewer } from "./song-lyrics-viewer";

export type QuickDrawerSong = {
  id: string;
  title: string;
  artist?: string | null;
  tone?: string | null;
  capo?: number | null;
  bpm?: number | null;
  timeSignature?: string | null;
  chords?: string | null;
  lyrics?: string | null;
  hasChords?: boolean;
  hasLyrics?: boolean;
  youtubeUrl?: string | null;
  youtubeMusicUrl?: string | null;
  spotifyUrl?: string | null;
};

type SongQuickDrawerProps = {
  song: QuickDrawerSong | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function SongQuickDrawer({
  song,
  open,
  onOpenChange,
}: SongQuickDrawerProps) {
  const { departments } = useSongArrangements(song?.id ?? null);
  const [selectedDepartmentId, setSelectedDepartmentId] = useState("");
  const needsFullSong = Boolean(
    open &&
      song &&
      ((song.hasChords && !song.chords) || (song.hasLyrics && !song.lyrics)),
  );
  const selectedDepartment =
    departments.find(
      (department) => department.departmentId === selectedDepartmentId,
    ) ??
    departments[0] ??
    null;

  if (!song) return null;
  const streamingLinks = getStreamingLinks(song);
  const sectionNotes = selectedDepartment?.notes;

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="flex max-h-[85dvh] flex-col gap-0 rounded-t-xl border-x-0 border-b-0 bg-popover p-0">
        <DrawerHeader className="relative border-b px-5 pt-3.5 pb-3 text-left! group-data-[vaul-drawer-direction=bottom]/drawer-content:text-left">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Music2Icon className="size-4" />
            </span>
            <DrawerTitle className="font-heading text-xl tracking-tight">
              {song.title}
            </DrawerTitle>
          </div>
          <DrawerDescription className="text-xs text-muted-foreground mt-0.5">
            {song.artist || "Artista não informado"}
          </DrawerDescription>

          <div className="flex flex-wrap items-center gap-1.5 pt-2 text-xs">
            {song.tone ? (
              <Badge variant="outline" className="font-semibold text-primary">
                Tom: {song.tone}
              </Badge>
            ) : null}
            {song.capo && song.capo > 0 ? (
              <Badge variant="secondary" className="text-[11px]">
                Capo {song.capo}
              </Badge>
            ) : null}
            {song.bpm ? (
              <Badge variant="secondary" className="font-mono text-[11px]">
                {song.bpm} BPM
              </Badge>
            ) : null}
            {song.timeSignature ? (
              <Badge variant="secondary" className="text-[11px]">
                {song.timeSignature}
              </Badge>
            ) : null}

            {streamingLinks.length > 0 ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11 gap-1.5 px-3 text-xs"
                    aria-label="Links de áudio da música"
                  >
                    <HeadphonesIcon className="size-3" />
                    Ouvir
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-56">
                  {streamingLinks.map((link) => (
                    <DropdownMenuItem key={link.platform} asChild>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noreferrer"
                        className="gap-2"
                      >
                        {isStreamingSearchUrl(link.url) ? (
                          <SearchIcon className="size-4 text-muted-foreground" />
                        ) : (
                          <ExternalLinkIcon className="size-4 text-muted-foreground" />
                        )}
                        <span>{streamingLinkLabel(link)}</span>
                      </a>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>

          {departments.length > 1 ? (
            <div className="mt-2 flex items-center gap-2">
              <span className="shrink-0 text-[11px] text-muted-foreground">
                Departamento
              </span>
              <DepartmentArrangementPicker
                id="quick-drawer-department"
                departments={departments.map((department) => ({
                  id: department.departmentId,
                  name: department.departmentName,
                }))}
                value={selectedDepartment?.departmentId ?? ""}
                onChange={setSelectedDepartmentId}
                className="min-w-0 flex-1"
              />
            </div>
          ) : null}
        </DrawerHeader>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 [-webkit-overflow-scrolling:touch] sm:p-6">
          {needsFullSong ? (
            <SongQuickDrawerLazyContent song={song} sectionNotes={sectionNotes} />
          ) : (
            <SongQuickDrawerTabs song={song} sectionNotes={sectionNotes} />
          )}
        </div>

        <DrawerFooter className="flex flex-col-reverse gap-2 border-t bg-popover px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <Button variant="outline" size="sm" className="min-h-11" asChild>
            <Link href={`/songs/${song.id}`}>
              Ver página completa da música ›
            </Link>
          </Button>

          <DrawerClose asChild>
            <Button size="sm" className="min-h-11">
              Fechar
            </Button>
          </DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

function SongQuickDrawerLazyContent({
  song,
  sectionNotes,
}: {
  song: QuickDrawerSong;
  sectionNotes?: Record<string, string>;
}) {
  const {
    data: fullSongData,
    isPending: isLoadingFullSong,
    isError: isFullSongError,
    refetch: refetchFullSong,
  } = useSongQuery(song.id);

  if (isLoadingFullSong) {
    return (
      <div
        role="status"
        aria-label="Carregando cifra e letra"
        className="flex flex-col gap-3 py-2"
      >
        <div className="h-9 w-52 animate-pulse rounded-lg bg-santuario-areia" />
        <div className="h-24 w-full animate-pulse rounded-xl bg-santuario-areia" />
        <div className="h-24 w-full animate-pulse rounded-xl bg-santuario-areia" />
        <p className="text-xs text-santuario-tinta-suave">
          Carregando cifra e letra…
        </p>
      </div>
    );
  }

  if (isFullSongError) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-santuario-linha bg-santuario-cartao p-6 text-center">
        <p className="text-sm font-medium text-santuario-tinta">
          Não foi possível carregar a cifra e a letra desta música.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11"
          onClick={() => void refetchFullSong()}
        >
          Tentar novamente
        </Button>
      </div>
    );
  }

  const resolvedSong = fullSongData?.song
    ? {
        ...song,
        chords: fullSongData.song.chords,
        lyrics: fullSongData.song.lyrics,
      }
    : song;

  return (
    <SongQuickDrawerTabs song={resolvedSong} sectionNotes={sectionNotes} />
  );
}

function SongQuickDrawerTabs({
  song,
  sectionNotes,
}: {
  song: QuickDrawerSong;
  sectionNotes?: Record<string, string>;
}) {
  const hasChords = song.hasChords ?? Boolean(song.chords?.trim());

  return (
    <Tabs defaultValue={hasChords ? "cifra" : "letra"} className="w-full">
      <TabsList className="mb-3 h-9 w-full justify-start overflow-x-auto scrollbar-none sm:w-fit">
        <TabsTrigger value="cifra" className="shrink-0 gap-1.5 text-xs">
          <FileMusicIcon className="size-3.5" />
          Cifra & Transposição
        </TabsTrigger>
        <TabsTrigger value="letra" className="shrink-0 gap-1.5 text-xs">
          <FileTextIcon className="size-3.5" />
          Letra
        </TabsTrigger>
      </TabsList>

      <TabsContent value="cifra" className="pt-1">
        {song.chords?.trim() ? (
          <ChordsViewer
            chords={song.chords}
            originalTone={song.tone}
            capo={song.capo}
            songTitle={song.title}
            songArtist={song.artist ?? undefined}
            sectionNotes={sectionNotes}
            canEditNotes={false}
          />
        ) : (
          <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
            Nenhuma cifra registrada para esta música.
          </div>
        )}
      </TabsContent>

      <TabsContent value="letra" className="pt-1">
        <SongLyricsViewer
          lyrics={song.lyrics ?? ""}
          sectionNotes={sectionNotes}
        />
      </TabsContent>
    </Tabs>
  );
}
