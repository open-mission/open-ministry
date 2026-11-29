export type ChordToken = string;

const SHARPS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_ALIASES: Record<string, string> = {
  Db: "C#",
  Eb: "D#",
  Gb: "F#",
  Ab: "G#",
  Bb: "A#",
  Cb: "B",
  Fb: "E",
  "B#": "C",
  "E#": "F",
};

const SHARP_TO_FLAT: Record<string, string> = {
  "C#": "Db",
  "D#": "Eb",
  "F#": "Gb",
  "G#": "Ab",
  "A#": "Bb",
};

export function normalizeTone(tone: string | null | undefined): string {
  if (!tone) return "C";
  const trimmed = tone.trim();
  if (!trimmed) return "C";
  const match = trimmed.match(/^([A-Ga-g])([#b]?)(.*)$/);
  if (!match) return "C";
  const [, rawRoot, accidental, suffix] = match;
  const root = rawRoot.toUpperCase();
  const key = accidental ? `${root}${accidental}` : root;
  return `${FLAT_ALIASES[key] ?? key}${suffix}`;
}

export function toneSemitones(tone: string): number {
  const normalized = normalizeTone(tone);
  const root = normalized.match(/^[A-G]#?/)?.[0] ?? "C";
  const index = SHARPS.indexOf(root);
  return index < 0 ? 0 : index;
}

/** Transposes a single chord, preserving quality, extensions and slash bass. */
export function transposeChord(chord: string, semitones: number): string {
  const parts = chord.trim().split("/");
  const transposed = parts.map((part) => {
    const match = part.match(/^([A-Ga-g][#b]?)(.*)$/);
    if (!match) return part;
    const [, root, rest] = match;
    const nextSharp = SHARPS[(toneSemitones(root) + semitones + 120) % 12];
    const preferFlat = root.includes("b") || (semitones < 0 && !root.includes("#"));
    const next = preferFlat ? SHARP_TO_FLAT[nextSharp] ?? nextSharp : nextSharp;
    return `${next}${rest}`;
  });
  return transposed.join("/");
}

const CHORD_TOKEN = /^[A-Ga-g][#b]?[A-Za-z0-9º°sus4M7/+#.-]*$/;

/** Only all-chord lines are transposed; lyrics and section headers stay untouched. */
export function transposeChordPro(content: string, semitones: number): string {
  if (!semitones) return content;
  return content
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => {
      if (/^\s*\[[^\]]+\]\s*$/.test(line)) return line;
      const tokens = line.trim().split(/\s+/).filter(Boolean);
      if (!tokens.length || !tokens.every((token) => CHORD_TOKEN.test(token))) return line;
      return line.replace(/[A-Ga-g][#b]?[^\s]*/g, (token) => transposeChord(token, semitones));
    })
    .join("\n");
}

export interface SongSection {
  readonly name: string;
  readonly lines: readonly string[];
}

/** Parses ChordPro-like sections ([Refrão], [Verso 1]) into stable blocks. */
export function parseSongSections(content: string | null | undefined): readonly SongSection[] {
  if (!content) return [];
  const sections: { name: string; lines: string[] }[] = [];
  for (const raw of content.replace(/\r\n/g, "\n").split("\n")) {
    const header = raw.trim().match(/^\[([^\]]+)\]$/);
    if (header) {
      sections.push({ name: header[1].trim(), lines: [] });
      continue;
    }
    if (!sections.length) sections.push({ name: "Livre", lines: [] });
    sections[sections.length - 1].lines.push(raw);
  }
  return sections.map((section) => ({ name: section.name, lines: [...section.lines] }));
}

export function semitonesBetween(from: string, to: string): number {
  const diff = toneSemitones(to) - toneSemitones(from);
  return ((diff % 12) + 12) % 12;
}
