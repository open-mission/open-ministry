import "server-only";

import type { SongUsagePort } from "@openministry/core";

import { EMPTY_SONG_USAGE } from "@/lib/song-usage";
import { getSong, listSongs } from "@/lib/songs";

export function createDrizzleSongUsagePort(): SongUsagePort {
  return {
    async listUsage(organizationId) {
      const songs = await listSongs(organizationId, undefined, { limit: 1000, offset: 0 });
      const usageMap: Record<string, unknown> = {};
      for (const song of songs) {
        usageMap[song.id] = song.usage;
      }
      return usageMap;
    },
    async getSongUsage(organizationId, songId) {
      const song = await getSong(organizationId, songId);
      if (!song) {
        return { usage: EMPTY_SONG_USAGE, planItems: [] };
      }
      return {
        usage: song.usage,
        planItems: song.planItems,
      };
    },
  };
}
