import "server-only";

import { calculateDayOfYear, getCachedVerseOfTheDay } from "@/lib/youversion";
import type { YouVersionPort } from "@openministry/core";

/** No credentials and no vendor internals leave this adapter. */
export function createYouVersionAdapter(): YouVersionPort {
  return {
    async getVerseOfTheDay(reference, language) {
      void reference;
      void language;
      const verse = await getCachedVerseOfTheDay(calculateDayOfYear());
      return {
        reference: verse.reference,
        text: verse.content,
        version: verse.versionName,
        imageUrl: verse.imageUrl,
      };
    },
  };
}
