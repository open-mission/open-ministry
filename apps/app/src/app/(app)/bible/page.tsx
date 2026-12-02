import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { BibleView } from "@/components/bible/bible-view";
import { PageSkeleton } from "@/components/ui/loading-state";
import {
  formatSundayLabel,
  getSundayReadings,
} from "@/features/bible/services/sunday-readings-service";
import { requireOrganizationContext } from "@/lib/organizations";
import {
  getCachedVerseOfTheDay,
  getYouVersionApiKey,
} from "@/lib/youversion";

export const metadata: Metadata = {
  title: "Bíblia Sagrada",
  description:
    "Leia as Escrituras, acompanhe o versículo do dia e as passagens do próximo culto.",
};

export default function BiblePage({
  searchParams,
}: {
  searchParams: Promise<{ passage?: string }>;
}) {
  return (
    <Suspense fallback={<BibleSkeleton />}>
      <BibleContent searchParams={searchParams} />
    </Suspense>
  );
}

async function BibleContent({
  searchParams,
}: {
  searchParams: Promise<{ passage?: string }>;
}) {
  await connection();
  const { organization } = await requireOrganizationContext();

  const { passage } = await searchParams;
  const apiKey = getYouVersionApiKey();
  const [votd, sunday] = await Promise.all([
    getCachedVerseOfTheDay(),
    getSundayReadings(organization.id),
  ]);

  const sundayContext = {
    readings: sunday.readings,
    eventLabel: sunday.event ? formatSundayLabel(sunday.event.startsAt) : null,
    eventTitle: sunday.event?.title ?? null,
    eventHref: sunday.event ? `/events/${sunday.event.id}` : null,
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-8">
      <BibleView
        apiKey={apiKey}
        initialPassage={passage}
        votd={votd}
        sunday={sundayContext}
      />
    </div>
  );
}

function BibleSkeleton() {
  return <PageSkeleton variant="detail" label="Carregando Bíblia Sagrada" />;
}