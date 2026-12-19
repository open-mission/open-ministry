import type { QuickDrawerSong } from "@/components/songs/song-quick-drawer";

export type PersonOption = {
  id: string;
  name: string;
  avatarUrl?: string | null;
};

export type SongOption = {
  id: string;
  title: string;
  artist?: string | null;
  tone?: string | null;
  capo?: number | null;
  bpm?: number | null;
  timeSignature?: string | null;
  chords?: string | null;
  lyrics?: string | null;
  youtubeUrl?: string | null;
  youtubeMusicUrl?: string | null;
  spotifyUrl?: string | null;
  collection?: string | null;
  tags?: string[] | null;
  lastEvent?: {
    id: string;
    title: string;
    startsAt: Date | string;
  } | null;
  eventCount?: number;
};

export type PlanCatalogState = {
  people: PersonOption[];
  songs: SongOption[];
  isLoadingPeople: boolean;
  isLoadingSongs: boolean;
  hasLoadedPeople: boolean;
  hasLoadedSongs: boolean;
  peopleError: string | null;
  songsError: string | null;
  songsForbidden: boolean;
  ensureLoaded: () => void;
  retryPeople: () => void;
  retrySongs: () => void;
};

export type RawPlanItem = {
  id: string;
  eventId: string;
  sectionId: string | null;
  type: string;
  title: string;
  description: string | null;
  durationSeconds: number;
  order: number;
  personId: string | null;
  customResponsible: string | null;
  songId?: string | null;
  song?: QuickDrawerSong | null;
  person?: {
    id: string;
    name: string;
    avatarUrl?: string | null;
    user?: { image?: string | null } | null;
  } | null;
};

export type PlanEditorProps = {
  eventId: string;
  eventTitle: string;
  startsAt: Date;
  endsAt: Date;
  planItems: RawPlanItem[];
  people?: PersonOption[];
  songs?: SongOption[];
  canManage: boolean;
};
