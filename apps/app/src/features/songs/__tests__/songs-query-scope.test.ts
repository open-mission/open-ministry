import { afterEach, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { QueryClient } from "@tanstack/react-query";

import {
  songKeys,
  songQueryOptions,
  songsListQueryOptions,
  type SongsQueryScope,
} from "@/hooks/use-songs";

const scopeA: SongsQueryScope = ["org-a", "user-a", "session-a"];
const otherOrg: SongsQueryScope = ["org-b", "user-a", "session-a"];
const otherUser: SongsQueryScope = ["org-a", "user-b", "session-a"];
const otherSession: SongsQueryScope = ["org-a", "user-a", "session-b"];
const originalFetch = globalThis.fetch;

const v1Song = {
  id: "song-1",
  organizationId: "org-a",
  title: "Canção",
  artist: null,
  tone: null,
  capo: 0,
  sortOrder: 0,
  bpm: null,
  timeSignature: null,
  lyrics: null,
  chords: null,
  youtubeUrl: null,
  youtubeMusicUrl: null,
  spotifyUrl: null,
  collection: null,
  tags: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function mockFetch(calls: string[]) {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);

    if (url === "/api/v1/songs/collections") {
      return Response.json({ data: [] });
    }
    if (url === "/api/v1/songs/usage") {
      return Response.json({ data: {} });
    }
    if (url === "/api/v1/songs/song-1/usage") {
      return Response.json({ data: { usage: null, planItems: [] } });
    }
    if (url === "/api/v1/songs/song-1") {
      return Response.json({ data: v1Song });
    }
    if (url.startsWith("/api/v1/songs?")) {
      return Response.json({ data: [v1Song] });
    }

    return new Response("not found", { status: 404 });
  }) as typeof fetch;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("Song Query scope", () => {
  it("isolates list and detail keys by organization, user and session", () => {
    expect(songKeys.list(scopeA)).toEqual([
      "songs",
      ["org-a", "user-a", "session-a"],
      "list",
      {},
    ]);
    expect(songKeys.detail(scopeA, "song-1")).toEqual([
      "songs",
      ["org-a", "user-a", "session-a"],
      "detail",
      "song-1",
    ]);
    expect(
      songKeys.list(scopeA, { search: "casa" }).slice(0, 3),
    ).toEqual([...songKeys.lists(scopeA)]);
    expect(songKeys.detail(scopeA, "song-1").slice(0, 3)).toEqual([
      ...songKeys.details(scopeA),
    ]);

    const scopes = [scopeA, otherOrg, otherUser, otherSession];
    const keys = scopes.map((scope) => [
      songKeys.list(scope),
      songKeys.detail(scope, "song-1"),
      songKeys.stage(scope, "song-1"),
      songKeys.offline(scope),
    ]);

    for (let index = 0; index < keys.length; index += 1) {
      for (let other = index + 1; other < keys.length; other += 1) {
        expect(keys[index]).not.toEqual(keys[other]);
      }
    }
  });

  it("deduplicates in-flight requests per scope and refetches for another scope", async () => {
    const calls: string[] = [];
    mockFetch(calls);
    const client = new QueryClient();

    try {
      const list = songsListQueryOptions(scopeA);
      await Promise.all([
        client.prefetchQuery(list),
        client.fetchQuery(list),
      ]);
      expect(calls).toHaveLength(3);

      await client.fetchQuery(list);
      expect(calls).toHaveLength(3);

      for (const scope of [otherOrg, otherUser, otherSession]) {
        const next = songsListQueryOptions(scope);
        expect(client.getQueryData(next.queryKey)).toBeUndefined();
        await client.fetchQuery(next);
      }
      expect(calls).toHaveLength(3 * 4);

      const detail = songQueryOptions(scopeA, "song-1");
      await Promise.all([
        client.prefetchQuery(detail),
        client.fetchQuery(detail),
      ]);
      expect(calls).toHaveLength(3 * 4 + 2);

      const otherDetail = songQueryOptions(otherOrg, "song-1");
      expect(client.getQueryData(otherDetail.queryKey)).toBeUndefined();
      await client.fetchQuery(otherDetail);
      expect(calls).toHaveLength(3 * 4 + 4);
    } finally {
      client.clear();
    }
  });

  it("invalidates lists and details only for the current scope", async () => {
    const client = new QueryClient();
    const listA = songKeys.list(scopeA);
    const otherList = songKeys.list(otherOrg);
    const detailA = songKeys.detail(scopeA, "song-1");
    const otherDetail = songKeys.detail(otherOrg, "song-1");

    client.setQueryData(listA, { songs: [], collections: [] });
    client.setQueryData(otherList, { songs: [], collections: [] });
    client.setQueryData(detailA, { song: v1Song });
    client.setQueryData(otherDetail, { song: v1Song });

    await client.invalidateQueries({ queryKey: songKeys.lists(scopeA) });
    await client.invalidateQueries({ queryKey: songKeys.details(scopeA) });

    expect(client.getQueryState(listA)?.isInvalidated).toBe(true);
    expect(client.getQueryState(detailA)?.isInvalidated).toBe(true);
    expect(client.getQueryState(otherList)?.isInvalidated).toBe(false);
    expect(client.getQueryState(otherDetail)?.isInvalidated).toBe(false);
    client.clear();
  });

  it("keeps song detail links on the shared default prefetch instead of per-link prefetch", () => {
    for (const file of [
      "song-card.tsx",
      "song-card-actions-menu.tsx",
      "song-quick-drawer.tsx",
    ]) {
      const source = readFileSync(
        join(import.meta.dir, "..", "components", file),
        "utf8",
      );
      expect(source).not.toContain("prefetch={true}");
    }
  });
});
