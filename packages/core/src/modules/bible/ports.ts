/** Verse shape returned to callers — never carries credentials or vendor internals. */
export interface VerseOfTheDay {
  readonly reference: string;
  readonly text: string;
  readonly version: string;
  readonly imageUrl?: string | null;
}

/** Injected by the host; core never imports an SDK, env var or framework code. */
export interface YouVersionPort {
  getVerseOfTheDay(
    reference?: string,
    language?: string,
  ): Promise<VerseOfTheDay | null>;
}
