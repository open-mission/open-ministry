import { describe, expect, it } from "bun:test";

import { ApiV1Error } from "../client";
import {
  createSongV1,
  deleteSongV1,
  getOfflineSongsV1,
  getSongArrangementsV1,
  getSongV1,
  getStageSongV1,
  importOnlineSongV1,
  listSongCollectionsV1,
  listSongsV1,
  reorderSongsV1,
  saveSongFormationV1,
  saveSongSectionNotesV1,
  searchOnlineSongsV1,
  transposeSongV1,
  updateSongV1,
} from "../songs-endpoints";

type RecordedCall = {
  url: string;
  init?: RequestInit;
};

function createStubFetch(
  responses: Array<{ status?: number; body: unknown; headers?: Record<string, string> }>,
) {
  const calls: RecordedCall[] = [];
  let cursor = 0;

  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    const next = responses[Math.min(cursor, responses.length - 1)] ?? {
      status: 200,
      body: { data: null },
    };
    cursor += 1;

    return new Response(JSON.stringify(next.body), {
      status: next.status ?? 200,
      headers: {
        "Content-Type": "application/json",
        ...(next.headers ?? {}),
      },
    });
  }) as typeof fetch;

  return { fetchImpl, calls };
}

describe("Onda F4 — Songs catalog & CRUD endpoints", () => {
  it("lists songs with all liturgical filters and omits empty params", async () => {
    const { fetchImpl, calls } = createStubFetch([
      { body: { data: [], meta: { page: 2, limit: 25, total: 40 } } },
      { body: { data: [] } },
    ]);

    const res = await listSongsV1(
      {
        search: "graça",
        tone: "G",
        tag: "adoracao",
        collection: "Ceia",
        sort: "title",
        page: 2,
        limit: 25,
      },
      { fetchImpl },
    );

    expect(res.meta).toEqual({ page: 2, limit: 25, total: 40 });
    expect(calls[0]?.url).toBe(
      "/api/v1/songs?search=gra%C3%A7a&tone=G&tag=adoracao&collection=Ceia&sort=title&page=2&limit=25",
    );
    expect(calls[0]?.init?.method).toBe("GET");
    expect(calls[0]?.init?.credentials).toBe("include");

    await listSongsV1({ search: "", tone: undefined }, { fetchImpl });
    expect(calls[1]?.url).toBe("/api/v1/songs");
  });

  it("creates, reads, updates, deletes, lists collections and reorders songs", async () => {
    const { fetchImpl, calls } = createStubFetch([
      { status: 201, body: { data: { id: "song-1", title: "Bondade de Deus" } } },
      { body: { data: ["Adoração", "Ceia"] } },
      { body: { data: { id: "song-1", title: "Bondade de Deus" } } },
      { body: { data: { id: "song-1", title: "Bondade de Deus (Ao Vivo)" } } },
      { body: { data: { id: "song-1" } } },
      { body: { data: { orderedIds: ["song-2", "song-1"] } } },
    ]);

    await createSongV1(
      {
        title: "Bondade de Deus",
        artist: "Isaías Saad",
        tone: "G",
        capo: 2,
        tags: ["adoração"],
      },
      { fetchImpl },
    );
    await listSongCollectionsV1({ fetchImpl });
    await getSongV1("song/1", { fetchImpl });
    await updateSongV1("song-1", { title: "Bondade de Deus (Ao Vivo)" }, { fetchImpl });
    await deleteSongV1("song-1", { fetchImpl });
    await reorderSongsV1(["song-2", "song-1"], { fetchImpl });

    expect(calls[0]?.url).toBe("/api/v1/songs");
    expect(calls[0]?.init?.method).toBe("POST");
    expect(JSON.parse(String(calls[0]?.init?.body))).toMatchObject({
      title: "Bondade de Deus",
      capo: 2,
    });

    expect(calls[1]?.url).toBe("/api/v1/songs/collections");
    expect(calls[2]?.url).toBe("/api/v1/songs/song%2F1");
    expect(calls[3]?.url).toBe("/api/v1/songs/song-1");
    expect(calls[3]?.init?.method).toBe("PATCH");
    expect(calls[4]?.url).toBe("/api/v1/songs/song-1");
    expect(calls[4]?.init?.method).toBe("DELETE");
    expect(calls[5]?.url).toBe("/api/v1/songs/order");
    expect(calls[5]?.init?.method).toBe("PUT");
    expect(JSON.parse(String(calls[5]?.init?.body))).toEqual({
      orderedIds: ["song-2", "song-1"],
    });
  });
});

describe("Onda F4 — Online search, transposition, stage, offline & arrangements", () => {
  it("searches and imports songs online", async () => {
    const { fetchImpl, calls } = createStubFetch([
      { body: { data: [{ externalId: "ext-1", title: "Lugar Secreto", artist: "Gabriela Rocha", tone: "C" }] } },
      { status: 201, body: { data: { id: "song-9", title: "Lugar Secreto" } } },
    ]);

    const results = await searchOnlineSongsV1("Lugar Secreto", { fetchImpl });
    expect(results.data).toHaveLength(1);
    expect(calls[0]?.url).toBe("/api/v1/songs/search-online?query=Lugar+Secreto");

    await importOnlineSongV1("ext-1", { fetchImpl });
    expect(calls[1]?.url).toBe("/api/v1/songs/import-online");
    expect(calls[1]?.init?.method).toBe("POST");
    expect(JSON.parse(String(calls[1]?.init?.body))).toEqual({
      externalId: "ext-1",
    });
  });

  it("transposes chords and loads stage + offline payloads", async () => {
    const { fetchImpl, calls } = createStubFetch([
      { body: { data: { songId: "song-1", originalTone: "G", tone: "A", semitones: 2, chords: "[A]" } } },
      { body: { data: { id: "song-1", title: "Bondade", version: "abc123", sections: [], notes: {}, formation: [] } } },
      { body: { data: [] } },
    ]);

    await transposeSongV1("song-1", { tone: "A" }, { fetchImpl });
    await getStageSongV1("song-1", { fetchImpl });
    await getOfflineSongsV1({ limit: 50 }, { fetchImpl });

    expect(calls[0]?.url).toBe("/api/v1/songs/song-1/transpose");
    expect(calls[0]?.init?.method).toBe("POST");
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ tone: "A" });

    expect(calls[1]?.url).toBe("/api/v1/songs/song-1/stage");
    expect(calls[2]?.url).toBe("/api/v1/songs/offline?limit=50");
  });

  it("reads arrangements and saves section notes and formation (including empty clear)", async () => {
    const { fetchImpl, calls } = createStubFetch([
      { body: { data: [{ departmentId: "dep-1", notes: {}, selectedFunctionIds: [], functions: [] }] } },
      { body: { data: { songId: "song-1", departmentId: "dep-1", count: 1 } } },
      { body: { data: { songId: "song-1", departmentId: "dep-1", functionIds: [] } } },
    ]);

    await getSongArrangementsV1("song-1", { fetchImpl });
    await saveSongSectionNotesV1(
      "song-1",
      {
        departmentId: "dep-1",
        notes: [{ sectionKey: "refrao#1", sectionLabel: "Refrão", note: "Entra bateria" }],
      },
      { fetchImpl },
    );
    await saveSongFormationV1(
      "song-1",
      { departmentId: "dep-1", functionIds: [] },
      { fetchImpl },
    );

    expect(calls[0]?.url).toBe("/api/v1/songs/song-1/arrangements");
    expect(calls[1]?.url).toBe("/api/v1/songs/song-1/notes");
    expect(calls[1]?.init?.method).toBe("POST");
    expect(JSON.parse(String(calls[1]?.init?.body))).toEqual({
      departmentId: "dep-1",
      notes: [{ sectionKey: "refrao#1", sectionLabel: "Refrão", note: "Entra bateria" }],
    });
    expect(calls[2]?.url).toBe("/api/v1/songs/song-1/formation");
    expect(JSON.parse(String(calls[2]?.init?.body))).toEqual({
      departmentId: "dep-1",
      functionIds: [],
    });
  });

  it("surfaces ApiV1Error on 403/429 responses", async () => {
    const { fetchImpl } = createStubFetch([
      {
        status: 429,
        headers: { "X-Request-Id": "req-songs-429" },
        body: {
          error: {
            code: "RATE_LIMITED",
            message: "Muitas buscas seguidas.",
          },
        },
      },
    ]);

    let caught: unknown;
    try {
      await searchOnlineSongsV1("Santo", { fetchImpl });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiV1Error);
    expect((caught as ApiV1Error).code).toBe("RATE_LIMITED");
    expect((caught as ApiV1Error).status).toBe(429);
    expect((caught as ApiV1Error).requestId).toBe("req-songs-429");
  });
});
