import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Cabeçalho editorial usado nas telas de Agenda, Cultos/Escalas e Disponibilidade.
 * Espelha o padrão dos quadros `2.4`, `2.5`, `1.8`, `1.13` do
 * `new-open-ministry.pen`: kicker em caixa alta, título em Fraunces e
 * subtítulo em Inter sobre os tokens `santuario-*`.
 */
export function EditorialHeader({
  kicker,
  title,
  description,
  actions,
  className,
}: {
  kicker?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-end justify-between gap-3",
        className,
      )}
    >
      <div className="min-w-0 space-y-1">
        {kicker ? (
          <p className="truncate text-[11px] font-semibold tracking-[0.14em] text-santuario-tinta-suave uppercase">
            {kicker}
          </p>
        ) : null}
        <h1 className="font-santuario-display text-[26px] leading-tight tracking-tight text-santuario-tinta xl:text-[30px]">
          {title}
        </h1>
        {description ? (
          <div className="max-w-2xl text-xs leading-relaxed text-santuario-tinta-suave">
            {description}
          </div>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  );
}