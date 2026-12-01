import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { StagePlayer } from "@/components/songs/stage-player";
import { getEvent } from "@/lib/events";
import { requireOrganizationContext } from "@/lib/organizations";
import { can } from "@/lib/permissions/service";

export const metadata: Metadata = {
  title: "Modo Palco",
};

const SECTION_TAG = /\[[^\]]+\]/;

export default async function StagePage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  await connection();
  const { eventId } = await params;
  const { organization } = await requireOrganizationContext();

  const hasAccess = await can("music", "read");
  if (!hasAccess) {
    notFound();
  }

  const event = await getEvent(organization.id, eventId);
  if (!event) {
    notFound();
  }

  const songs = (event.planItems ?? [])
    .filter((item) => item.song)
    .map((item) => {
      const song = item.song!;
      return {
        id: song.id,
        title: song.title,
        artist: song.artist,
        tone: song.tone,
        capo: song.capo ?? 0,
        bpm: song.bpm,
        timeSignature: song.timeSignature,
        chords: song.chords,
        hasSectionTags: Boolean(song.chords && SECTION_TAG.test(song.chords)),
      };
    });

  if (songs.length === 0) {
    notFound();
  }

  return (
    <StagePlayer eventId={event.id} eventTitle={event.title} songs={songs} />
  );
}
