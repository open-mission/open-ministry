"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  MinusIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  XIcon,
} from "lucide-react";

import {
  parseSongSections,
  transposeChord,
  transposeChordsText,
} from "@/lib/music/chords-utils";
import { cn } from "@/lib/utils";

export type StageSong = {
  id: string;
  title: string;
  artist: string | null;
  tone: string | null;
  capo: number;
  bpm: number | null;
  timeSignature: string | null;
  chords: string | null;
  /** `true` quando a cifra tem marcadores `[Seção]` no próprio texto. */
  hasSectionTags: boolean;
};

const SCROLL_SPEEDS = [0.4, 0.7, 1, 1.6] as const;

/**
 * Modo Palco (frame 1.5): cifra ao vivo com transposição, auto-rolagem e
 * troca de música. Cabeçalho e seções só aparecem quando existem no dado —
 * sem marcador `[Seção]` a cifra é renderizada como bloco único.
 */
export function StagePlayer({
  eventId,
  eventTitle,
  songs,
}: {
  eventId: string;
  eventTitle: string;
  songs: StageSong[];
}) {
  const [index, setIndex] = useState(0);
  const [semitones, setSemitones] = useState(0);
  const [scrolling, setScrolling] = useState(false);
  const [speedIndex, setSpeedIndex] = useState(2);
  const scrollRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<number | null>(null);
  const carryRef = useRef(0);

  const song = songs[index];
  const total = songs.length;

  const transposed = song?.chords
    ? transposeChordsText(song.chords, semitones)
    : "";
  const sections = song?.hasSectionTags ? parseSongSections(transposed) : [];
  const tuneLabel = song?.tone
    ? semitones === 0
      ? song.tone
      : transposeChord(song.tone, semitones)
    : null;

  useEffect(() => {
    if (!scrolling) {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      return;
    }

    const step = () => {
      const node = scrollRef.current;
      if (node) {
        carryRef.current += SCROLL_SPEEDS[speedIndex];
        const delta = Math.floor(carryRef.current);
        if (delta >= 1) {
          carryRef.current -= delta;
          node.scrollTop += delta;
        }
        if (node.scrollTop + node.clientHeight >= node.scrollHeight - 1) {
          setScrolling(false);
          return;
        }
      }
      frameRef.current = requestAnimationFrame(step);
    };

    frameRef.current = requestAnimationFrame(step);
    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [scrolling, speedIndex]);

  function goTo(next: number) {
    if (next < 0 || next >= total) return;
    setIndex(next);
    setSemitones(0);
    setScrolling(false);
    scrollRef.current?.scrollTo({ top: 0 });
  }

  if (!song) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-santuario-pinho-profundo text-santuario-sobre-hero">
      <header className="flex shrink-0 items-center justify-between gap-3 px-4 pt-4 pb-2">
        <Link
          href={`/events/${eventId}`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-santuario-sobre-hero/80 hover:text-santuario-sobre-hero focus-visible:ring-2 focus-visible:ring-santuario-sobre-hero focus-visible:outline-none"
        >
          <XIcon className="size-4" aria-hidden="true" />
          Sair
        </Link>
        <p className="text-[11px] font-semibold tracking-[0.16em] text-santuario-sobre-hero/70 uppercase tabular-nums">
          {index + 1} de {total} · Ao vivo
        </p>
        <span className="w-14" aria-hidden="true" />
      </header>

      <div className="flex shrink-0 flex-col gap-1 px-4">
        <p className="truncate text-xs text-santuario-sobre-hero/60">
          {eventTitle}
        </p>
        <h1 className="font-santuario-display text-2xl leading-tight font-semibold">
          {song.title}
        </h1>
        <p className="truncate text-xs text-santuario-sobre-hero/70">
          {song.artist ?? "Artista não informado"}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-3 px-4 py-3">
        <div className="flex items-center gap-1 rounded-xl border border-santuario-sobre-hero/20 bg-santuario-sobre-hero/5 p-1">
          <button
            type="button"
            onClick={() => setSemitones((value) => value - 1)}
            disabled={semitones <= -6}
            className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-santuario-sobre-hero/10 disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-santuario-sobre-hero focus-visible:outline-none"
            aria-label="Descer meio tom"
          >
            <MinusIcon className="size-4" aria-hidden="true" />
          </button>
          <span className="min-w-16 text-center">
            <span className="block text-[10px] tracking-[0.14em] text-santuario-sobre-hero/60 uppercase">
              Tom
            </span>
            <span className="block font-santuario-mono text-sm font-semibold">
              {tuneLabel ?? (semitones > 0 ? `+${semitones}` : semitones)}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setSemitones((value) => value + 1)}
            disabled={semitones >= 6}
            className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-santuario-sobre-hero/10 disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-santuario-sobre-hero focus-visible:outline-none"
            aria-label="Subir meio tom"
          >
            <PlusIcon className="size-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs text-santuario-sobre-hero/70 tabular-nums">
          {song.bpm ? `${song.bpm} BPM` : "BPM não informado"}
          {song.timeSignature ? ` · ${song.timeSignature}` : ""}
          {song.capo > 0 ? ` · Capo ${song.capo}` : ""}
        </p>
      </div>

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-28"
      >
        {song.chords ? (
          sections.length > 0 ? (
            <div className="flex flex-col gap-6">
              {sections.map((section) => (
                <section key={section.id} className="space-y-2">
                  <h2 className="text-[11px] font-semibold tracking-[0.16em] text-santuario-menta uppercase">
                    {section.name}
                  </h2>
                  <pre className="font-santuario-mono text-[13px] leading-relaxed whitespace-pre-wrap text-santuario-sobre-hero">
                    {section.content}
                  </pre>
                </section>
              ))}
            </div>
          ) : (
            <pre className="font-santuario-mono text-[13px] leading-relaxed whitespace-pre-wrap text-santuario-sobre-hero">
              {transposed}
            </pre>
          )
        ) : (
          <p className="text-sm text-santuario-sobre-hero/70">
            Esta música ainda não tem cifra cadastrada.
          </p>
        )}
      </div>

      <footer className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 border-t border-santuario-sobre-hero/15 bg-santuario-pinho-profundo/95 px-4 py-3 backdrop-blur">
        <button
          type="button"
          onClick={() => goTo(index - 1)}
          disabled={index === 0}
          className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-medium disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-santuario-sobre-hero focus-visible:outline-none"
        >
          <ChevronLeftIcon className="size-4" aria-hidden="true" />
          Anterior
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setScrolling((value) => !value)}
            aria-pressed={scrolling}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-santuario-sobre-hero focus-visible:outline-none",
              scrolling
                ? "bg-santuario-sobre-hero text-santuario-sobre-hero-tinta"
                : "border border-santuario-sobre-hero/25 bg-santuario-sobre-hero/5",
            )}
          >
            {scrolling ? (
              <PauseIcon className="size-4" aria-hidden="true" />
            ) : (
              <PlayIcon className="size-4" aria-hidden="true" />
            )}
            Auto-rolar
          </button>
          <button
            type="button"
            onClick={() =>
              setSpeedIndex((value) => (value + 1) % SCROLL_SPEEDS.length)
            }
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-santuario-sobre-hero/25 text-xs font-semibold tabular-nums focus-visible:ring-2 focus-visible:ring-santuario-sobre-hero focus-visible:outline-none"
            aria-label={`Velocidade da rolagem: ${SCROLL_SPEEDS[speedIndex]}x`}
          >
            {SCROLL_SPEEDS[speedIndex]}x
          </button>
        </div>

        <button
          type="button"
          onClick={() => goTo(index + 1)}
          disabled={index === total - 1}
          className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-medium disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-santuario-sobre-hero focus-visible:outline-none"
        >
          Próxima
          <ChevronRightIcon className="size-4" aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
}