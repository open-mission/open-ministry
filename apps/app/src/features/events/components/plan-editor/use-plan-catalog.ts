"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ApiV1Error, getApiV1ErrorMessage } from "@/lib/api-v1/client";
import { listPeopleV1 } from "@/lib/api-v1/ministerial-endpoints";
import {
  listSongsV1,
  listSongUsageV1,
  type V1Song,
} from "@/lib/api-v1/songs-endpoints";
import type { SongUsageSummary } from "@/lib/song-usage";
import type {
  PersonOption,
  PlanCatalogState,
  SongOption,
} from "./plan-editor.types";

const PEOPLE_PAGE_SIZE = 100;
const SONGS_PAGE_SIZE = 100;
const MAX_CATALOG_PAGES = 10;
const SONGS_REVALIDATE_AFTER_MS = 15_000;

function mapSongToOption(
  song: V1Song,
  usage?: SongUsageSummary,
): SongOption {
  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    tone: song.tone,
    capo: song.capo,
    bpm: song.bpm,
    timeSignature: song.timeSignature,
    chords: song.chords,
    lyrics: song.lyrics,
    youtubeUrl: song.youtubeUrl,
    youtubeMusicUrl: song.youtubeMusicUrl,
    spotifyUrl: song.spotifyUrl,
    collection: song.collection,
    tags: song.tags,
    lastEvent: usage?.lastEvent
      ? {
          id: usage.lastEvent.eventId,
          title: usage.lastEvent.eventTitle,
          startsAt: usage.lastEvent.startsAt,
        }
      : null,
    eventCount: usage?.eventCount,
  };
}

async function fetchAllPeopleV1(): Promise<PersonOption[]> {
  const collected: PersonOption[] = [];

  for (let page = 1; page <= MAX_CATALOG_PAGES; page += 1) {
    const response = await listPeopleV1({ page, limit: PEOPLE_PAGE_SIZE });
    const items = response.data ?? [];

    for (const person of items) {
      collected.push({
        id: person.id,
        name: person.name,
        avatarUrl: null,
      });
    }

    if (items.length < PEOPLE_PAGE_SIZE) {
      break;
    }
  }

  return collected.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

async function fetchAllSongsV1(): Promise<SongOption[]> {
  const [firstPage, usageResponse] = await Promise.all([
    listSongsV1({ page: 1, limit: SONGS_PAGE_SIZE, sort: "title" }),
    listSongUsageV1().catch(() => ({ data: {} as Record<string, unknown> })),
  ]);

  const usageMap = (usageResponse.data ?? {}) as Record<
    string,
    SongUsageSummary
  >;
  const allSongs: V1Song[] = [...(firstPage.data ?? [])];
  const meta = firstPage.meta as
    | { totalPages?: number; hasNext?: boolean }
    | undefined;

  if (meta?.hasNext) {
    const totalPages = Math.min(
      typeof meta.totalPages === "number" ? meta.totalPages : MAX_CATALOG_PAGES,
      MAX_CATALOG_PAGES,
    );
    const remainingPages = [];
    for (let page = 2; page <= totalPages; page += 1) {
      remainingPages.push(
        listSongsV1({ page, limit: SONGS_PAGE_SIZE, sort: "title" }),
      );
    }
    const pages = await Promise.all(remainingPages);
    for (const pageResult of pages) {
      allSongs.push(...(pageResult.data ?? []));
    }
  }

  return allSongs.map((song) => mapSongToOption(song, usageMap[song.id]));
}

export function usePlanCatalog({
  initialPeople,
  initialSongs,
  canManage,
}: {
  initialPeople?: PersonOption[];
  initialSongs?: SongOption[];
  canManage: boolean;
}): PlanCatalogState {
  const hasInitialPeople = initialPeople !== undefined;
  const hasInitialSongs = initialSongs !== undefined;

  const [fetchedPeople, setFetchedPeople] = useState<PersonOption[]>([]);
  const [fetchedSongs, setFetchedSongs] = useState<SongOption[]>([]);
  const [hasFetchedSongs, setHasFetchedSongs] = useState(false);
  const [hasLoadedPeople, setHasLoadedPeople] = useState(hasInitialPeople);
  const [hasLoadedSongs, setHasLoadedSongs] = useState(hasInitialSongs);
  const [isLoadingPeople, setIsLoadingPeople] = useState(false);
  const [isLoadingSongs, setIsLoadingSongs] = useState(false);
  const [peopleError, setPeopleError] = useState<string | null>(null);
  const [songsError, setSongsError] = useState<string | null>(null);
  const [songsForbidden, setSongsForbidden] = useState(false);

  const mountedRef = useRef(true);
  const peopleInFlightRef = useRef<Promise<void> | null>(null);
  const songsInFlightRef = useRef<Promise<void> | null>(null);
  const peopleResolvedRef = useRef(hasInitialPeople);
  const songsResolvedRef = useRef(hasInitialSongs);
  const songsInvalidatedRef = useRef(false);
  const catalogUsedRef = useRef(false);
  const songsLoadedAtRef = useRef<number | null>(null);

  const loadPeople = useCallback(
    (force = false) => {
      if (!canManage || hasInitialPeople) return;
      if (peopleInFlightRef.current || (!force && peopleResolvedRef.current)) {
        return;
      }

      setIsLoadingPeople(true);
      setPeopleError(null);

      const request = fetchAllPeopleV1()
        .then((result) => {
          if (!mountedRef.current) return;
          peopleResolvedRef.current = true;
          setFetchedPeople(result);
          setHasLoadedPeople(true);
          setPeopleError(null);
        })
        .catch((error: unknown) => {
          if (!mountedRef.current) return;
          if (
            error instanceof ApiV1Error &&
            (error.code === "FORBIDDEN" || error.status === 403)
          ) {
            peopleResolvedRef.current = true;
            setFetchedPeople([]);
            setHasLoadedPeople(true);
            setPeopleError(null);
            return;
          }
          setPeopleError(
            getApiV1ErrorMessage(
              error,
              "Não foi possível carregar as pessoas.",
            ),
          );
        })
        .finally(() => {
          peopleInFlightRef.current = null;
          if (mountedRef.current) {
            setIsLoadingPeople(false);
          }
        });

      peopleInFlightRef.current = request;
    },
    [canManage, hasInitialPeople],
  );

  const loadSongs = useCallback(function refreshSongs(force = false) {
      if (!canManage || (hasInitialSongs && !force)) return;
      if (songsInFlightRef.current || (!force && songsResolvedRef.current)) {
        return;
      }

      setIsLoadingSongs(true);
      setSongsError(null);
      songsInvalidatedRef.current = false;

      const request = fetchAllSongsV1()
        .then((result) => {
          if (!mountedRef.current) return;
          songsResolvedRef.current = true;
          setHasFetchedSongs(true);
          songsLoadedAtRef.current = Date.now();
          setFetchedSongs(result);
          setHasLoadedSongs(true);
          setSongsForbidden(false);
          setSongsError(null);
        })
        .catch((error: unknown) => {
          if (!mountedRef.current) return;
          if (
            error instanceof ApiV1Error &&
            (error.code === "FORBIDDEN" ||
              error.code === "NOT_FOUND" ||
              error.status === 403 ||
              error.status === 404)
          ) {
            songsResolvedRef.current = true;
            setHasFetchedSongs(true);
            setFetchedSongs([]);
            setHasLoadedSongs(true);
            setSongsForbidden(true);
            setSongsError(null);
            return;
          }
          setSongsError(
            getApiV1ErrorMessage(
              error,
              "Não foi possível carregar o repertório.",
            ),
          );
        })
        .finally(() => {
          songsInFlightRef.current = null;
          if (mountedRef.current) {
            setIsLoadingSongs(false);
            if (songsInvalidatedRef.current) refreshSongs(true);
          }
        });

      songsInFlightRef.current = request;
    }, [canManage, hasInitialSongs]);

  useEffect(() => {
    mountedRef.current = true;
    const onCatalogInvalidated = () => {
      songsInvalidatedRef.current = true;
      if (catalogUsedRef.current) loadSongs(true);
    };
    const onWindowFocus = () => {
      if (catalogUsedRef.current) loadSongs(true);
    };
    window.addEventListener("openministry:song-catalog-invalidated", onCatalogInvalidated);
    window.addEventListener("focus", onWindowFocus);
    return () => {
      mountedRef.current = false;
      window.removeEventListener("openministry:song-catalog-invalidated", onCatalogInvalidated);
      window.removeEventListener("focus", onWindowFocus);
    };
  }, [loadSongs]);

  const ensureLoaded = useCallback(() => {
    if (!canManage) return;
    catalogUsedRef.current = true;
    loadPeople(false);
    const stale =
      songsLoadedAtRef.current === null ||
      Date.now() - songsLoadedAtRef.current >= SONGS_REVALIDATE_AFTER_MS;
    loadSongs(songsInvalidatedRef.current || stale);
  }, [canManage, loadPeople, loadSongs]);

  const retryPeople = useCallback(() => {
    loadPeople(true);
  }, [loadPeople]);

  const retrySongs = useCallback(() => {
    loadSongs(true);
  }, [loadSongs]);

  const people = initialPeople ?? fetchedPeople;
  const songs = hasFetchedSongs ? fetchedSongs : initialSongs ?? fetchedSongs;

  return useMemo(
    () => ({
      people,
      songs,
      isLoadingPeople: hasInitialPeople ? false : isLoadingPeople,
      isLoadingSongs: hasInitialSongs || hasFetchedSongs ? false : isLoadingSongs,
      hasLoadedPeople: hasInitialPeople ? true : hasLoadedPeople,
      hasLoadedSongs: hasInitialSongs ? true : hasLoadedSongs,
      peopleError,
      songsError,
      songsForbidden,
      ensureLoaded,
      retryPeople,
      retrySongs,
    }),
    [
      people,
      songs,
      hasFetchedSongs,
      hasInitialPeople,
      hasInitialSongs,
      isLoadingPeople,
      isLoadingSongs,
      hasLoadedPeople,
      hasLoadedSongs,
      peopleError,
      songsError,
      songsForbidden,
      ensureLoaded,
      retryPeople,
      retrySongs,
    ],
  );
}
