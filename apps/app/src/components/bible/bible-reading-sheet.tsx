import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Folha de leitura editorial dos quadros `BI.1` e `BI.2`: papel branco sobre o
 * pergaminho, raio 22, respiro 28/34 no desktop. Sómoldura — o texto continua
 * vindo do leitor YouVersion.
 */
export function BibleReadingSheet({
  header,
  children,
  className,
}: {
  header?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      data-slot="bible-reading-sheet"
      className={cn(
        "overflow-hidden rounded-[22px] border border-santuario-linha bg-santuario-cartao",
        className,
      )}
    >
      {header ? (
        <div className="border-b border-santuario-linha/70 px-1 py-1.5 sm:px-3">
          {header}
        </div>
      ) : null}
      <div className="px-4 py-5 sm:px-8 sm:py-7">{children}</div>
    </section>
  );
}