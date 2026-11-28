/* -------------------------------------------------------------------------- */
/*                                   Songs                                    */
/* -------------------------------------------------------------------------- */

export type V1SongSort = "title" | "sortOrder";

export type V1Song = {
  id: string;
  organizationId: string;
  title: string;
  artist: string | null;
  tone: string | null;
  capo: number;
  sortOrder: number;
  bpm: number | null;
  timeSignature: string | null;
  lyrics: string | null;
  chords: string | null;
  youtubeUrl: string | null;
  youtubeMusicUrl: string | null;
  spotifyUrl: string | null;
  collection: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
};

export type V1SongInput = {
  title: string;
  artist?: string;
  tone?: string;
  capo?: number;
  bpm?: number | null;
  timeSignature?: string;
  lyrics?: string;
  chords?: string;
  youtubeUrl?: string;
  youtubeMusicUrl?: string;
  spotifyUrl?: string;
  collection?: string;
  tags?: string[];
};

export type V1ListSongsParams = {
  search?: string;
  tone?: string;
  tag?: string;
  collection?: string;
  sort?: V1SongSort;
  page?: number;
  limit?: number;
};

export type V1DeleteSongResult = { id: string };

export type V1ReorderSongsResult = { orderedIds: string[] };

/* -------------------------------------------------------------------------- */
/*                               Online Search                                */
/* -------------------------------------------------------------------------- */

export type V1OnlineSongResult = {
  externalId: string;
  title: string;
  artist: string | null;
  tone: string | null;
};

/* -------------------------------------------------------------------------- */
/*                               Transposition                                */
/* -------------------------------------------------------------------------- */

export type V1TransposeInput = {
  tone?: string;
  semitones?: number;
};

export type V1TransposeResult = {
  songId: string;
  originalTone: string | null;
  tone: string | null;
  semitones: number;
  chords: string | null;
};

/* -------------------------------------------------------------------------- */
/*                            Stage & Offline Mode                            */
/* -------------------------------------------------------------------------- */

export type V1StageSection = {
  key: string;
  name: string;
  lines: string[];
};

export type V1StageFormationItem = {
  functionId: string;
  name: string;
};

export type V1StageSong = {
  id: string;
  title: string;
  artist: string | null;
  tone: string | null;
  capo: number;
  bpm: number | null;
  timeSignature: string | null;
  collection: string | null;
  tags: string[];
  sections: V1StageSection[];
  notes: Record<string, string>;
  formation: V1StageFormationItem[];
  updatedAt: string;
  version: string;
};

/* -------------------------------------------------------------------------- */
/*                                Arrangements                                */
/* -------------------------------------------------------------------------- */

export type V1SongArrangement = {
  departmentId: string;
  notes: Record<string, string>;
  selectedFunctionIds: string[];
  functions: Array<{ id: string; name: string }>;
};

export type V1SectionNoteInput = {
  sectionKey: string;
  sectionLabel?: string;
  note: string;
};

export type V1SaveSectionNotesInput = {
  departmentId: string;
  notes: V1SectionNoteInput[];
};

export type V1SaveSectionNotesResult = {
  songId: string;
  departmentId: string;
  count: number;
};

export type V1SaveFormationInput = {
  departmentId: string;
  functionIds: string[];
};

export type V1SaveFormationResult = {
  songId: string;
  departmentId: string;
  functionIds: string[];
};
