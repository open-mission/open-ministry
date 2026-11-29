import "server-only";

import {
  fetchLyricsDetails,
  searchSongsOnline,
  type OnlineSongResult,
} from "@/lib/music/lyrics-service";
import type { LyricsSearchPort, OnlineSongDetails, OnlineSongResult as CoreResult } from "@openministry/core";

import { isValidExternalId } from "../helpers";

export function createLyricsSearchAdapter(): LyricsSearchPort {
  return {
    async search(query: string): Promise<readonly CoreResult[]> {
      const clean = query.trim();
      if (clean.length < 2 || clean.length > 120) return [];
      const results = await searchSongsOnline(clean);
      return results.slice(0, 10).map((item) => ({
        externalId: item.id,
        title: item.title,
        artist: item.artist || null,
        tone: null,
      }));
    },
    async getDetails(externalId: string): Promise<OnlineSongDetails | null> {
      if (!isValidExternalId(externalId)) return null;
      // Both providers are allowlisted hosts; the caller never supplies a URL.
      const found = await searchSongsOnline(externalId);
      const match = found.find((item) => item.id === externalId);
      const candidates: OnlineSongResult[] = match
        ? [match]
        : [
            { id: externalId, title: "Música importada", artist: "", source: "lrclib" },
            { id: externalId, title: "Música importada", artist: "", source: "vagalume" },
          ];
      for (const candidate of candidates) {
        try {
          const lyrics = await fetchLyricsDetails(candidate);
          if (!lyrics) continue;
          return {
            externalId,
            title: candidate.title || "Música importada",
            artist: candidate.artist || null,
            tone: null,
            lyrics,
            chords: null,
          };
        } catch {
          continue;
        }
      }
      return null;
    },
  };
}
