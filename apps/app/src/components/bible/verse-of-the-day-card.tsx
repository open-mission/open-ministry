"use client";

import { useState } from "react";
import { CheckIcon, Share2Icon } from "lucide-react";
import { toast } from "sonner";

import type { VerseOfTheDayData } from "@/lib/youversion";
import { cn } from "@/lib/utils";

type VerseOfTheDayVariant = "quote" | "hero";

/**
 * Versículo do dia em duas roupas, ambas do `new-open-ministry.pen`:
 *
 * - `quote` — quadro `BI.1 · Mobile`, cartão verde-claro dentro da leitura.
 * - `hero` — quadro `BI.2 · Desktop`, coluna de contexto sobre `pinho`.
 *
 * O texto vem do YouVersion (`getCachedVerseOfTheDay`); nada é fixo aqui.
 */
export function VerseOfTheDayCard({
  verse,
  variant,
  className,
}: {
  verse: VerseOfTheDayData;
  variant: VerseOfTheDayVariant;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const shareText = `“${verse.content}” — ${verse.reference} (${verse.versionName})`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      toast.success("Versículo copiado!");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não foi possível copiar.");
    }
  };

  const share = async () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `Versículo do Dia: ${verse.reference}`,
          text: shareText,
        });
        return;
      } catch {
        // Cancelado pelo usuário: cai no fallback de cópia.
      }
    }

    await copy();
  };

  if (variant === "quote") {
    return (
      <article
        data-slot="bible-votd-quote"
        className={cn(
          "rounded-[18px] bg-santuario-pinho-suave p-4",
          className,
        )}
      >
        <p className="text-[11px] font-bold tracking-[0.14em] text-santuario-pinho uppercase">
          Versículo do dia
        </p>
        <p className="mt-1 text-[12px] font-semibold text-santuario-pinho">
          {verse.reference}
          <span className="font-normal text-santuario-tinta-suave">
            {" · "}
            {verse.versionName}
          </span>
        </p>
        <p className="mt-2 font-santuario-display text-[15px] leading-relaxed text-santuario-tinta">
          “{verse.content}”
        </p>
      </article>
    );
  }

  return (
    <article
      data-slot="bible-votd-hero"
      className={cn(
        "flex flex-col gap-3 rounded-[22px] bg-santuario-hero-fim p-5",
        className,
      )}
    >
      {verse.imageUrl ? (
        <div className="overflow-hidden rounded-[14px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={verse.imageUrl}
            alt=""
            aria-hidden="true"
            className="h-[128px] w-full object-cover"
          />
        </div>
      ) : null}
      <p className="text-[11px] font-bold tracking-[0.14em] text-santuario-ouro-sagrado uppercase">
        Versículo do dia
      </p>
      <p className="font-santuario-display text-[16px] leading-relaxed text-santuario-sobre-hero">
        “{verse.content}”
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px] font-semibold text-santuario-menta">
          {verse.reference}
          <span className="font-normal text-santuario-sobre-hero/70">
            {" · "}
            {verse.versionName}
          </span>
        </p>
        <button
          type="button"
          onClick={share}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-santuario-sobre-hero/15 px-3 text-[11px] font-semibold text-santuario-sobre-hero transition-colors hover:bg-santuario-sobre-hero/25 focus-visible:ring-2 focus-visible:ring-santuario-menta focus-visible:ring-offset-2 focus-visible:ring-offset-santuario-hero-fim focus-visible:outline-none"
        >
          {copied ? (
            <CheckIcon className="size-3.5" aria-hidden="true" />
          ) : (
            <Share2Icon className="size-3.5" aria-hidden="true" />
          )}
          {copied ? "Copiado" : "Compartilhar"}
        </button>
      </div>
    </article>
  );
}