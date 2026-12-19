"use client";

import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  createSongV1,
  deleteSongV1,
  getOfflineSongsV1,
  getSongUsageV1,
  getSongV1,
  getStageSongV1,
  listSongCollectionsV1,
  listSongsV1,
  listSongUsageV1,
  updateSongV1,
  type V1Song,
  type V1SongInput,
} from "@/lib/api-v1/songs-endpoints";
import type { SongInput } from "@/lib/music/songs-schema";
import { EMPTY_SONG_USAGE, type SongUsageSummary } from "@/lib/song-usage";
import type { SongRecord, SongWithDetails, SongWithUsage } from "@/lib/songs";
import {
  useSongsQueryScope,
  type SongsQueryScope,
} from "./songs-query-scope";

export type { SongsQueryScope } from "./songs-query-scope";

const SONGS_STALE_TIME = 2 * 60 * 1000;

function toV1SongInput(data: SongInput): V1SongInput {
  return {
    title: data.title,
    artist: data.artist || undefined,
    tone: data.tone || undefined,
    capo: data.capo ?? 0,
    bpm: data.bpm ?? null,
    timeSignature: data.timeSignature || undefined,
    lyrics: data.lyrics || undefined,
    chords: data.chords || undefined,
    youtubeUrl: data.youtubeUrl || undefined,
    youtubeMusicUrl: data.youtubeMusicUrl || undefined,
    spotifyUrl: data.spotifyUrl || undefined,
    collection: data.collection || undefined,
    tags: data.tags ?? [],
  };
}

function toSongRecord(song: V1Song): SongRecord {
  return {
    ...song,
    createdById: null,
    createdAt: new Date(song.createdAt),
    updatedAt: new Date(song.updatedAt),
  };
}

export type SongsApiResponse = {
  songs: SongWithUsage[];
  collections: string[];
};

export type SongApiResponse = {
  song: SongWithDetails;
};

export const songKeys = {
  all: (scope: SongsQueryScope) => ["songs", scope] as const,
  lists: (scope: SongsQueryScope) =>
    [...songKeys.all(scope), "list"] as const,
  list: (scope: SongsQueryScope, filters?: { search?: string }) =>
    [...songKeys.lists(scope), filters ?? {}] as const,
  details: (scope: SongsQueryScope) =>
    [...songKeys.all(scope), "detail"] as const,
  detail: (scope: SongsQueryScope, id: string) =>
    [...songKeys.details(scope), id] as const,
  stage: (scope: SongsQueryScope, id: string) =>
    [...songKeys.all(scope), "stage", id] as const,
  offline: (scope: SongsQueryScope, limit = 100) =>
    [...songKeys.all(scope), "offline", limit] as const,
};

async function fetchSongs(search?: string): Promise<SongsApiResponse> {
  const [songsRes, collectionsRes, usageRes] = await Promise.all([
    listSongsV1({ search: search || undefined, limit: 100 }),
    listSongCollectionsV1(),
    listSongUsageV1(),
  ]);

  const usageMap = (usageRes.data ?? {}) as Record<string, SongUsageSummary>;
  const songs: SongWithUsage[] = (songsRes.data ?? []).map((song) => ({
    ...toSongRecord(song),
    usage: usageMap[song.id] ?? EMPTY_SONG_USAGE,
  }));

  return {
    songs,
    collections: collectionsRes.data ?? [],
  };
}

async function fetchSong(songId: string): Promise<SongApiResponse> {
  const [songRes, usageRes] = await Promise.all([
    getSongV1(songId),
    getSongUsageV1(songId),
  ]);

  const usageData = usageRes.data as {
    usage?: SongUsageSummary;
    planItems?: SongWithDetails["planItems"];
  };

  return {
    song: {
      ...toSongRecord(songRes.data),
      usage: usageData?.usage ?? EMPTY_SONG_USAGE,
      planItems: usageData?.planItems ?? [],
    },
  };
}

export function songsListQueryOptions(
  scope: SongsQueryScope,
  search?: string,
) {
  return queryOptions({
    queryKey: songKeys.list(scope, search ? { search } : undefined),
    queryFn: () => fetchSongs(search),
    staleTime: SONGS_STALE_TIME,
  });
}

export function songQueryOptions(scope: SongsQueryScope, songId: string) {
  return queryOptions({
    queryKey: songKeys.detail(scope, songId),
    queryFn: () => fetchSong(songId),
    staleTime: SONGS_STALE_TIME,
  });
}

async function createSongRequest(data: SongInput): Promise<{ song: SongRecord }> {
  const res = await createSongV1(toV1SongInput(data));
  return { song: toSongRecord(res.data) };
}

async function updateSongRequest({
  songId,
  data,
}: {
  songId: string;
  data: SongInput;
}): Promise<{ song: SongWithDetails | SongRecord }> {
  const res = await updateSongV1(songId, toV1SongInput(data));
  return { song: toSongRecord(res.data) };
}

async function deleteSongRequest(songId: string): Promise<{ ok: boolean; songId: string }> {
  await deleteSongV1(songId);
  return { ok: true, songId };
}

export function useStageSongQuery(songId: string, enabled = true) {
  const scope = useSongsQueryScope();

  return useQuery({
    queryKey: songKeys.stage(scope, songId),
    queryFn: async () => (await getStageSongV1(songId)).data,
    enabled: Boolean(songId) && enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useOfflineSongsQuery(limit = 100, enabled = true) {
  const scope = useSongsQueryScope();

  return useQuery({
    queryKey: songKeys.offline(scope, limit),
    queryFn: async () => (await getOfflineSongsV1({ limit })).data,
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useSongsQuery(options?: {
  search?: string;
  initialData?: SongsApiResponse;
}) {
  const scope = useSongsQueryScope();

  return useQuery({
    ...songsListQueryOptions(scope, options?.search),
    initialData: options?.initialData,
    placeholderData: keepPreviousData,
  });
}

export function useSongQuery(
  songId: string,
  options?: { initialData?: SongApiResponse },
) {
  const scope = useSongsQueryScope();

  return useQuery({
    ...songQueryOptions(scope, songId),
    initialData: options?.initialData,
    placeholderData: keepPreviousData,
    enabled: Boolean(songId),
  });
}

export function useCreateSongMutation() {
  const queryClient = useQueryClient();
  const scope = useSongsQueryScope();

  return useMutation({
    mutationFn: createSongRequest,
    onSuccess: (result) => {
      // Invalida listas e adiciona pré-populado nos detalhes
      const createdSong: SongWithDetails = {
        ...result.song,
        planItems: [],
        usage: EMPTY_SONG_USAGE,
      };
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new Event("openministry:song-catalog-invalidated"),
        );
      }
      queryClient.setQueryData(songKeys.detail(scope, result.song.id), {
        song: createdSong,
      });

      const previousLists = queryClient.getQueriesData<SongsApiResponse>({
        queryKey: songKeys.lists(scope),
      });
      for (const [key, cachedList] of previousLists) {
        if (cachedList) {
          const nextCollections = new Set(cachedList.collections ?? []);
          if (result.song.collection?.trim()) {
            nextCollections.add(result.song.collection.trim());
          }
          queryClient.setQueryData<SongsApiResponse>(key, {
            ...cachedList,
            songs: [
              { ...result.song, usage: EMPTY_SONG_USAGE },
              ...(cachedList.songs ?? []),
            ],
            collections: Array.from(nextCollections).sort((a, b) =>
              a.localeCompare(b, "pt-BR"),
            ),
          });
        }
      }

      queryClient.invalidateQueries({ queryKey: songKeys.lists(scope) });
    },
  });
}

export function useUpdateSongMutation() {
  const queryClient = useQueryClient();
  const scope = useSongsQueryScope();

  return useMutation({
    mutationFn: updateSongRequest,
    onMutate: async ({ songId, data }) => {
      // 1. Cancelar refetches concorrentes para evitar sobrescrever a atualização otimista
      await queryClient.cancelQueries({ queryKey: songKeys.detail(scope, songId) });
      await queryClient.cancelQueries({ queryKey: songKeys.lists(scope) });

      // 2. Snapshot do estado anterior
      const previousDetail = queryClient.getQueryData<SongApiResponse>(
        songKeys.detail(scope, songId),
      );

      const previousLists = queryClient.getQueriesData<SongsApiResponse>({
        queryKey: songKeys.lists(scope),
      });

      // 3. Atualização otimista do detalhe da música (0ms na UI)
      if (previousDetail?.song) {
        queryClient.setQueryData<SongApiResponse>(songKeys.detail(scope, songId), {
          song: {
            ...previousDetail.song,
            ...data,
            updatedAt: new Date(),
          },
        });
      }

      // 4. Atualização otimista de todas as listas em cache (0ms na listagem)
      for (const [key, cachedList] of previousLists) {
        if (cachedList?.songs) {
          const nextCollections = new Set(cachedList.collections ?? []);
          if (data.collection?.trim()) {
            nextCollections.add(data.collection.trim());
          }

          queryClient.setQueryData<SongsApiResponse>(key, {
            ...cachedList,
            songs: cachedList.songs.map((s) =>
              s.id === songId
                ? {
                    ...s,
                    ...data,
                    updatedAt: new Date(),
                  }
                : s,
            ),
            collections: Array.from(nextCollections).sort((a, b) =>
              a.localeCompare(b, "pt-BR"),
            ),
          });
        }
      }

      return { previousDetail, previousLists };
    },
    onError: (_err, { songId }, context) => {
      // Reverter para o estado anterior em caso de erro
      if (context?.previousDetail) {
        queryClient.setQueryData(
          songKeys.detail(scope, songId),
          context.previousDetail,
        );
      }
      if (context?.previousLists) {
        for (const [key, cachedList] of context.previousLists) {
          queryClient.setQueryData(key, cachedList);
        }
      }
    },
    onSettled: (_data, _error, { songId }) => {
      // Sincronizar com o servidor em background
      queryClient.invalidateQueries({ queryKey: songKeys.detail(scope, songId) });
      queryClient.invalidateQueries({ queryKey: songKeys.lists(scope) });
    },
  });
}

export function useDeleteSongMutation() {
  const queryClient = useQueryClient();
  const scope = useSongsQueryScope();

  return useMutation({
    mutationFn: deleteSongRequest,
    onMutate: async (songId) => {
      await queryClient.cancelQueries({ queryKey: songKeys.lists(scope) });
      await queryClient.cancelQueries({ queryKey: songKeys.detail(scope, songId) });

      const previousLists = queryClient.getQueriesData<SongsApiResponse>({
        queryKey: songKeys.lists(scope),
      });

      // Remoção otimista em todas as listas de músicas
      for (const [key, cachedList] of previousLists) {
        if (cachedList?.songs) {
          queryClient.setQueryData<SongsApiResponse>(key, {
            ...cachedList,
            songs: cachedList.songs.filter((s) => s.id !== songId),
          });
        }
      }

      return { previousLists };
    },
    onError: (_err, _songId, context) => {
      if (context?.previousLists) {
        for (const [key, cachedList] of context.previousLists) {
          queryClient.setQueryData(key, cachedList);
        }
      }
    },
    onSettled: (_data, _error, songId) => {
      queryClient.removeQueries({ queryKey: songKeys.detail(scope, songId) });
      queryClient.invalidateQueries({ queryKey: songKeys.lists(scope) });
    },
  });
}
