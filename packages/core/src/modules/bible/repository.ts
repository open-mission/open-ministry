import type { VerseOfTheDay, YouVersionPort } from "./ports";

/** In-memory fake: hosts inject the real YouVersion adapter in production. */
export function createInMemoryYouVersionPort(
  seed: { verse?: VerseOfTheDay | null } = {},
): YouVersionPort {
  return {
    async getVerseOfTheDay() {
      return seed.verse ? { ...seed.verse } : null;
    },
  };
}
