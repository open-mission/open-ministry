/**
 * Passagens do domingo — leitura derivada do cronograma do culto.
 *
 * Não existe coluna dedicada a "passagem bíblica" no schema: `event_plan_item`
 * guarda um `title` livre. Até o contrato dedicado existir, o cartão lê os
 * itens do cronograma do próximo culto e reconhece apenas títulos que **começam**
 * com uma referência (`João 15:1-8`, `Salmos 100:1-5`, `1 Coríntios 13:4-7`) ou
 * que a trazem depois de um prefixo conhecido (`Leitura bíblica: …`).
 *
 * Nada aqui inventa dado: sem item reconhecido, a lista sai vazia e a tela
 * mostra um estado honesto em vez de referência de exemplo.
 *
 * O dia em que `event_plan_item.passage` existir, troque `extractPassage` por
 * uma leitura direta da coluna e apague o parser.
 */

export type SundayReading = {
  id: string;
  reference: string;
  note: string | null;
};

export type ParsedPassage = {
  reference: string;
  note: string | null;
};

/** Prefixos que o cronograma usa na prática antes da referência. */
const KNOWN_PREFIXES = [
  /^leitura\s+bíblica\s*[:–—-]\s*/i,
  /^leitura\s*[:–—-]\s*/i,
  /^passagem\s*[:–—-]\s*/i,
];

/**
 * Livro opcionalmente numerado (`1 João`), opcionalmente composto
 * (`Cantares de Salomão`), seguido de capítulo e versículo(s).
 */
const REFERENCE_PATTERN =
  /^((?:[1-3]\s*)?\p{Lu}[\p{L}.]*(?:\s+de\s+\p{Lu}[\p{L}.]*)?)\s+(\d{1,3})(?::(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?)?/u;

/** Separação entre a referência e a nota que o cronograma escreveu depois. */
const TRAILING_SEPARATOR = /^[\s\-–—:|·,;]+/;

function normalizeWhitespace(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

/**
 * Extrai a referência de um título livre do cronograma.
 * Conservador de propósito: título que não começa com referência devolve
 * `null`, para o cartão nunca exibir o que não foi escrito por alguém.
 */
export function parseScriptureReference(raw: string): ParsedPassage | null {
  if (typeof raw !== "string") {
    return null;
  }

  let candidate = normalizeWhitespace(raw);
  if (!candidate) {
    return null;
  }

  for (const prefix of KNOWN_PREFIXES) {
    const stripped = candidate.replace(prefix, "");
    if (stripped !== candidate) {
      candidate = normalizeWhitespace(stripped);
      break;
    }
  }

  const match = REFERENCE_PATTERN.exec(candidate);
  if (!match) {
    return null;
  }

  const reference = normalizeWhitespace(match[0]);
  const note = normalizeWhitespace(
    candidate.slice(match[0].length).replace(TRAILING_SEPARATOR, ""),
  );

  return { reference, note: note || null };
}

/** Primeiro campo com referência: `title` do item e, na falta, a descrição. */
export function extractPassage(item: {
  title?: string | null;
  description?: string | null;
}): ParsedPassage | null {
  return (
    parseScriptureReference(item.title ?? "") ??
    parseScriptureReference(item.description ?? "")
  );
}

/**
 * Converte os itens do cronograma em passagens, sem repetir a mesma referência.
 * O limite mantém o cartão curto, como no quadro BI.2.
 */
export function buildSundayReadings(
  items: Array<{
    id: string;
    title?: string | null;
    description?: string | null;
  }>,
  limit = 4,
): SundayReading[] {
  const seen = new Set<string>();
  const readings: SundayReading[] = [];

  for (const item of items) {
    const passage = extractPassage(item);
    if (!passage) {
      continue;
    }

    const key = passage.reference.toLocaleLowerCase("pt-BR");
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    readings.push({
      id: item.id,
      reference: passage.reference,
      note: passage.note,
    });

    if (readings.length >= limit) {
      break;
    }
  }

  return readings;
}