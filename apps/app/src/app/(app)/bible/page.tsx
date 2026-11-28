import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { BibleView } from "@/components/bible/bible-view";
import { PageSkeleton } from "@/components/ui/loading-state";
import { requireOrganizationContext } from "@/lib/organizations";
import {
  getCachedVerseOfTheDay,
  getYouVersionApiKey,
} from "@/lib/youversion";

export const metadata: Metadata = {
  title: "Bíblia Sagrada",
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
  await requireOrganizationContext();

  const { passage } = await searchParams;
  const apiKey = getYouVersionApiKey();
  const votd = await getCachedVerseOfTheDay();

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-8">
      <BibleView apiKey={apiKey} initialPassage={passage} votd={votd} />
    </div>
  );
}

function BibleSkeleton() {
  return <PageSkeleton variant="detail" label="Carregando Bíblia Sagrada" />;
}
