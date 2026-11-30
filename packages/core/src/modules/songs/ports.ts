import type { Page } from "../../shared/pagination";
import type { SongInput } from "./schemas";

export interface SongRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly title: string;
  readonly artist: string | null;
  readonly tone: string | null;
  readonly capo: number;
  readonly sortOrder: number;
  readonly bpm: number | null;
  readonly timeSignature: string | null;
  readonly lyrics: string | null;
  readonly chords: string | null;
  readonly youtubeUrl: string | null;
  readonly youtubeMusicUrl: string | null;
  readonly spotifyUrl: string | null;
  readonly collection: string | null;
  readonly tags: readonly string[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface SongSectionNote {
  readonly departmentId: string;
  readonly sectionKey: string;
  readonly sectionLabel: string | null;
  readonly note: string;
}

export interface SongFormation {
  readonly departmentId: string;
  readonly functionId: string;
  readonly functionName: string;
  readonly sortOrder: number;
}

export interface OnlineSongResult {
  readonly externalId: string;
  readonly title: string;
  readonly artist: string | null;
  readonly tone: string | null;
}

export interface OnlineSongDetails extends OnlineSongResult {
  readonly lyrics: string | null;
  readonly chords: string | null;
}

export interface SongRepositoryPort {
  list(organizationId: string, filter: {
    search?: string;
    tone?: string;
    tag?: string;
    collection?: string;
    sort: "title" | "sortOrder";
    page: number;
    limit: number;
  }): Promise<Page<SongRecord>>;
  listCollections(organizationId: string): Promise<readonly string[]>;
  findById(organizationId: string, songId: string): Promise<SongRecord | null>;
  create(organizationId: string, input: SongInput): Promise<SongRecord>;
  update(organizationId: string, songId: string, patch: Partial<SongInput>): Promise<SongRecord>;
  remove(organizationId: string, songId: string): Promise<void>;
  reorder(organizationId: string, orderedIds: readonly string[]): Promise<void>;
  listNotes(organizationId: string, songId: string, departmentIds: readonly string[]): Promise<readonly SongSectionNote[]>;
  saveNotes(organizationId: string, songId: string, departmentId: string, notes: readonly { sectionKey: string; sectionLabel?: string; note: string }[]): Promise<void>;
  listFormation(organizationId: string, songId: string, departmentIds: readonly string[]): Promise<readonly SongFormation[]>;
  saveFormation(organizationId: string, songId: string, departmentId: string, functionIds: readonly string[]): Promise<void>;
}

/** Injected by the host — core never imports fetch clients or framework code. */
export interface LyricsSearchPort {
  search(query: string): Promise<readonly OnlineSongResult[]>;
  getDetails(externalId: string): Promise<OnlineSongDetails | null>;
}

export interface SongUsagePort {
  listUsage(organizationId: string): Promise<Record<string, unknown>>;
  getSongUsage(
    organizationId: string,
    songId: string,
  ): Promise<{ usage: unknown; planItems: readonly unknown[] }>;
}
