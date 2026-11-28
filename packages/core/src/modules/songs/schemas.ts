import { z } from "zod";

/** Only http(s) links — blocks javascript:, data: and other dangerous schemes. */
export const httpUrlSchema = z.string().trim().max(500).refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}, "Only http(s) URLs are allowed.");

export const songSchema = z.object({
  title: z.string().trim().min(1).max(160),
  artist: z.string().trim().max(120).optional(),
  tone: z.string().trim().max(10).optional(),
  capo: z.number().int().min(0).max(12).default(0),
  bpm: z.number().int().min(20).max(300).nullable().optional(),
  timeSignature: z.string().trim().max(10).optional(),
  lyrics: z.string().max(20000).optional(),
  chords: z.string().max(30000).optional(),
  youtubeUrl: httpUrlSchema.optional(),
  youtubeMusicUrl: httpUrlSchema.optional(),
  spotifyUrl: httpUrlSchema.optional(),
  collection: z.string().trim().max(100).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
});

export const listSongsSchema = z.object({
  search: z.string().trim().max(120).optional(),
  tone: z.string().trim().max(10).optional(),
  tag: z.string().trim().max(40).optional(),
  collection: z.string().trim().max(100).optional(),
  sort: z.enum(["title", "sortOrder"]).default("sortOrder"),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const reorderSongsSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1).max(500),
});

export const sectionNoteSchema = z.object({
  sectionKey: z.string().trim().min(1).max(120),
  sectionLabel: z.string().trim().max(120).optional(),
  note: z.string().trim().max(2000),
});

export const sectionNotesSchema = z.object({
  departmentId: z.string().min(1),
  notes: z.array(sectionNoteSchema).max(100),
});

export const formationSchema = z.object({
  departmentId: z.string().min(1),
  functionIds: z.array(z.string().min(1)).max(100),
});

export const onlineQuerySchema = z.object({
  query: z.string().trim().min(2).max(120),
});

export const importOnlineSchema = z.object({
  externalId: z.string().min(1),
});

export const transposeSchema = z.object({
  tone: z.string().trim().min(1).max(10).optional(),
  semitones: z.number().int().min(-12).max(12).optional(),
});

export type SongInput = z.input<typeof songSchema>;
export type ListSongsInput = z.infer<typeof listSongsSchema>;
