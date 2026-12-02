import Link from "next/link";
import { BookOpenIcon } from "lucide-react";

import type { SundayReading } from "@/features/bible/lib/scripture-readings";
import { cn } from "@/lib/utils";

/**
 * Cartão "Passagens do domingo" dos quadros `BI.1` e `BI.2`.
 *
 * A lista vem do cronograma do próximo culto
 * (`features/bible/services/sunday-readings-service.ts`). Quando o cronograma
 * ainda não registra leitura, o cartão diz isso — não preenche com referência de
 * exemplo.
 */
export function SundayPassagesCard({
  readings,
  eventLabel,
  eventTitle,
  eventHref,
  className,
}: {
  readings: SundayReading[];
  eventLabel?: string | null;
  eventTitle?: string | null;
  eventHref?: string | null;
  className?: string;
}) {
  const heading = eventLabel
    ? `Passagens do domingo · ${eventLabel}`
    : "Passagens do domingo";

  return (
    <section
      data-slot="bible-sunday-passages"
      aria-labelledby="bible-sunday-passages-title"
      className={cn(
        "flex flex-col gap-2.5 rounded-[20px] bg-santuario-alabastro p-[18px]",
        className,
      )}
    >
      <p
        id="bible-sunday-passages-title"
        className="text-[11px] font-bold tracking-[0.14em] text-santuario-pinho uppercase"
      >
        {heading}
      </p>

      {eventTitle ? (
        <p className="-mt-1 text-[11px] text-santuario-tinta-suave">{eventTitle}</p>
      ) : null}

      {readings.length > 0 ? (
        <ul className="flex flex-col gap-2.5">
          {readings.map((reading) => (
            <li
              key={reading.id}
              className="rounded-[13px] bg-santuario-cartao px-[13px] py-[11px]"
            >
              <p className="font-santuario-display text-[15px] leading-snug text-santuario-tinta">
                {reading.reference}
              </p>
              {reading.note ? (
                <p className="mt-0.5 text-[11px] leading-snug text-santuario-tinta-suave">
                  {reading.note}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-[13px] bg-santuario-cartao px-[13px] py-3">
          <p className="flex items-center gap-2 text-[12px] font-semibold text-santuario-tinta">
            <BookOpenIcon className="size-4 text-santuario-pinho" aria-hidden="true" />
            Nenhuma passagem registrada
          </p>
          <p className="mt-1 text-[11px] leading-snug text-santuario-tinta-suave">
            Escreva a leitura do culto no cronograma para ela aparecer aqui.
          </p>
          {eventHref ? (
            <Link
              href={eventHref}
              className="mt-2 inline-flex min-h-11 items-center text-[11px] font-semibold text-santuario-pinho underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-santuario-pinho/40 focus-visible:outline-none"
            >
              Abrir o cronograma do culto
            </Link>
          ) : null}
        </div>
      )}
    </section>
  );
}