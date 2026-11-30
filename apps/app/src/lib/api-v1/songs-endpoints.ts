import { apiV1Request, type ApiV1RequestOptions } from "./client";
import type {
  V1DeleteSongResult,
  V1ListSongsParams,
  V1OnlineSongResult,
  V1ReorderSongsResult,
  V1SaveFormationInput,
  V1SaveFormationResult,
  V1SaveSectionNotesInput,
  V1SaveSectionNotesResult,
  V1Song,
  V1SongArrangement,
  V1SongInput,
  V1StageSong,
  V1TransposeInput,
  V1TransposeResult,
} from "./songs-types";

export type * from "./songs-types";

function withQuery(path: string, params: Record<string, unknown>) {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    query.set(key, String(value));
  }

  const suffix = query.toString();
  return suffix ? `${path}?${suffix}` : path;
}

/* -------------------------------------------------------------------------- */
/*                               Catalog & CRUD                               */
/* -------------------------------------------------------------------------- */

export function listSongsV1(
  params: V1ListSongsParams = {},
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Song[]>(withQuery("/songs", params), {
    ...options,
    method: "GET",
  });
}

export function createSongV1(
  input: V1SongInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Song>("/songs", {
    ...options,
    method: "POST",
    body: input,
  });
}

export function listSongCollectionsV1(options?: ApiV1RequestOptions) {
  return apiV1Request<string[]>("/songs/collections", {
    ...options,
    method: "GET",
  });
}

export function listSongUsageV1(options?: ApiV1RequestOptions) {
  return apiV1Request<Record<string, unknown>>("/songs/usage", {
    ...options,
    method: "GET",
  });
}

export function getSongUsageV1(id: string, options?: ApiV1RequestOptions) {
  return apiV1Request<{ usage: unknown; planItems: unknown[] }>(
    `/songs/${encodeURIComponent(id)}/usage`,
    {
      ...options,
      method: "GET",
    },
  );
}

export function getSongV1(id: string, options?: ApiV1RequestOptions) {
  return apiV1Request<V1Song>(`/songs/${encodeURIComponent(id)}`, {
    ...options,
    method: "GET",
  });
}

export function updateSongV1(
  id: string,
  input: V1SongInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Song>(`/songs/${encodeURIComponent(id)}`, {
    ...options,
    method: "PATCH",
    body: input,
  });
}

export function deleteSongV1(id: string, options?: ApiV1RequestOptions) {
  return apiV1Request<V1DeleteSongResult>(`/songs/${encodeURIComponent(id)}`, {
    ...options,
    method: "DELETE",
  });
}

export function reorderSongsV1(
  orderedIds: readonly string[],
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1ReorderSongsResult>("/songs/order", {
    ...options,
    method: "PUT",
    body: { orderedIds: [...orderedIds] },
  });
}

/* -------------------------------------------------------------------------- */
/*                            Online Search/Import                            */
/* -------------------------------------------------------------------------- */

export function searchOnlineSongsV1(
  query: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1OnlineSongResult[]>(
    withQuery("/songs/search-online", { query }),
    {
      ...options,
      method: "GET",
    },
  );
}

export function importOnlineSongV1(
  externalId: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Song>("/songs/import-online", {
    ...options,
    method: "POST",
    body: { externalId },
  });
}

/* -------------------------------------------------------------------------- */
/*                      Transposition, Stage & Offline                        */
/* -------------------------------------------------------------------------- */

export function transposeSongV1(
  id: string,
  input: V1TransposeInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1TransposeResult>(
    `/songs/${encodeURIComponent(id)}/transpose`,
    {
      ...options,
      method: "POST",
      body: input,
    },
  );
}

export function getStageSongV1(id: string, options?: ApiV1RequestOptions) {
  return apiV1Request<V1StageSong>(`/songs/${encodeURIComponent(id)}/stage`, {
    ...options,
    method: "GET",
  });
}

export function getOfflineSongsV1(
  params: { limit?: number } = {},
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1StageSong[]>(withQuery("/songs/offline", params), {
    ...options,
    method: "GET",
  });
}

/* -------------------------------------------------------------------------- */
/*                                Arrangements                                */
/* -------------------------------------------------------------------------- */

export function getSongArrangementsV1(
  id: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1SongArrangement[]>(
    `/songs/${encodeURIComponent(id)}/arrangements`,
    {
      ...options,
      method: "GET",
    },
  );
}

export function saveSongSectionNotesV1(
  id: string,
  input: V1SaveSectionNotesInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1SaveSectionNotesResult>(
    `/songs/${encodeURIComponent(id)}/notes`,
    {
      ...options,
      method: "POST",
      body: input,
    },
  );
}

export function saveSongFormationV1(
  id: string,
  input: V1SaveFormationInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1SaveFormationResult>(
    `/songs/${encodeURIComponent(id)}/formation`,
    {
      ...options,
      method: "POST",
      body: input,
    },
  );
}
