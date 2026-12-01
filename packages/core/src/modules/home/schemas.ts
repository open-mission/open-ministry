import { z } from "zod";

export const homeTeamMemberSchema = z.object({
  personId: z.string(),
  name: z.string(),
  /** Função exercida no culto (ex.: "Voz", "Violão"). */
  role: z.string(),
  avatarUrl: z.string().nullable(),
});

export const homeServiceSongSchema = z.object({
  songId: z.string(),
  title: z.string(),
  /** Tom da música; `null` quando a cifra ainda não tem tom definido. */
  key: z.string().nullable(),
});

export const homeNextServiceSchema = z.object({
  eventId: z.string(),
  title: z.string(),
  startsAt: z.string(),
});

export const homeOverviewSchema = z.object({
  nextService: homeNextServiceSchema.nullable(),
  team: z.array(homeTeamMemberSchema),
  songs: z.array(homeServiceSongSchema),
  membership: z.object({ joinedAt: z.string().nullable() }),
});

export type HomeOverview = z.infer<typeof homeOverviewSchema>;