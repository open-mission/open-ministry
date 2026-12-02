"use client";

import {
  YouVersionProvider,
  BibleReader,
  VerseOfTheDay,
} from "@youversion/platform-react-ui";
import "@youversion/platform-react-ui/styles.css";

import { EditorialHeader } from "@/components/app/editorial-header";
import { useIsBelowLg } from "@/hooks/use-is-below-lg";
import { BibleReadingSheet } from "@/components/bible/bible-reading-sheet";
import { SundayPassagesCard } from "@/components/bible/sunday-passages-card";
import { VerseOfTheDayCard } from "@/components/bible/verse-of-the-day-card";
import type { SundayReading } from "@/features/bible/lib/scripture-readings";
import type { VerseOfTheDayData } from "@/lib/youversion";

type SundayContext = {
  readings: SundayReading[];
  eventLabel: string | null;
  eventTitle: string | null;
  eventHref: string | null;
};

/**
 * Bíblia no padrão Santuário — quadros `BI.1` (mobile) e `BI.2` (desktop) do
 * `new-open-ministry.pen`.
 *
 * O leitor continua sendo o embed do YouVersion (`BibleReader`): ele fornece
 * capítulo, versículos, seletor de livro/versão, tamanho de fonte e busca. O que
 * este componente acrescenta é o invólucro editorial — folha de leitura branca,
 * coluna de contexto e cartão de passagens do domingo.
 */
export function BibleView({
  apiKey,
  initialPassage,
  votd,
  sunday,
}: {
  apiKey: string;
  initialPassage?: string;
  votd?: VerseOfTheDayData;
  sunday?: SundayContext;
}) {
  const isBelowLg = useIsBelowLg();
  const initialBook = initialPassage?.split(".")[0] || "JHN";
  const initialChapter = initialPassage?.split(".")[1] || "1";

  const passagesCard = sunday ? (
    <SundayPassagesCard
      readings={sunday.readings}
      eventLabel={sunday.eventLabel}
      eventTitle={sunday.eventTitle}
      eventHref={sunday.eventHref}
    />
  ) : null;

  return (
    <YouVersionProvider appKey={apiKey} locale="pt-BR">
      <div className="flex w-full flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_344px] lg:items-start lg:gap-6">
        <div className="flex min-w-0 flex-col gap-4">
          <EditorialHeader
            kicker="Escrituras"
            title="Bíblia Sagrada"
            description="Leia o capítulo, alterne a versão e acompanhe as passagens do próximo culto."
          />

          {votd ? (
            <VerseOfTheDayCard
              verse={votd}
              variant="quote"
              className="lg:hidden"
            />
          ) : null}

          <BibleReader.Root
            defaultVersionId={129}
            defaultLanguageId="por"
            defaultBook={initialBook}
            defaultChapter={initialChapter}
            verseActions="popover"
          >
            <BibleReadingSheet
              header={
                <BibleReader.Toolbar search={isBelowLg ? "none" : "control"} />
              }
              className="min-h-0"
            >
              <div className="min-h-[52vh] lg:min-h-[560px]">
                <BibleReader.Content />
              </div>
            </BibleReadingSheet>
          </BibleReader.Root>

          {passagesCard ? (
            <div className="lg:hidden">{passagesCard}</div>
          ) : null}
        </div>

        <aside className="hidden min-w-0 flex-col gap-4 lg:flex">
          {votd ? (
            <VerseOfTheDayCard verse={votd} variant="hero" />
          ) : (
            <div className="rounded-[22px] bg-santuario-hero-fim p-5">
              <VerseOfTheDay versionId={129} size="default" />
            </div>
          )}
          {passagesCard}
        </aside>
      </div>
    </YouVersionProvider>
  );
}