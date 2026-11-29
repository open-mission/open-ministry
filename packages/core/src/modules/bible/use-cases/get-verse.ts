import type { ActorContext } from "../../../shared/actor";
import { assertCanReadBible } from "../policy";
import type { VerseOfTheDay } from "../ports";
import { verseQuerySchema } from "../schemas";
import type { BibleDeps } from "./types";

/** Public, offline-safe verse. Contains no API key, token or vendor internals. */
export const DEFAULT_VERSE_OF_THE_DAY: VerseOfTheDay = {
  reference: "Salmos 119:105",
  text: "Lâmpada para os meus pés é a tua palavra e luz, para o meu caminho.",
  version: "NVI",
};

function publicVerse(verse: VerseOfTheDay): VerseOfTheDay {
  return {
    reference: verse.reference,
    text: verse.text,
    version: verse.version,
    ...(verse.imageUrl ? { imageUrl: verse.imageUrl } : {}),
  };
}

export async function getVerse(
  deps: BibleDeps,
  actor: ActorContext,
  input: unknown = {},
) {
  assertCanReadBible(actor);
  const { reference, language } = verseQuerySchema.parse(input ?? {});

  let verse: VerseOfTheDay | null = null;
  try {
    verse = await deps.youVersion.getVerseOfTheDay(reference, language);
  } catch {
    verse = null;
  }

  if (!verse?.reference || !verse.text || !verse.version) {
    return { ...DEFAULT_VERSE_OF_THE_DAY };
  }
  return publicVerse(verse);
}

export const getVerseOfTheDay = getVerse;
