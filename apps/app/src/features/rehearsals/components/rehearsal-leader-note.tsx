import { StickyNoteIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * "Bilhete do líder" dos quadros D.6 e 1.14.
 *
 * O texto é a descrição do ensaio — é o único campo livre que a liderança já
 * preenche pelo formulário de ensaio. Sem descrição, o cartão só aparece para
 * quem pode editar, como convite a escrever a orientação.
 */
export function RehearsalLeaderNote({
  note,
  leaderName,
  rosterCount,
  canEdit,
  onEdit,
  className,
}: {
  note: string | null;
  leaderName: string | null;
  rosterCount: number;
  canEdit: boolean;
  onEdit?: () => void;
  className?: string;
}) {
  const body = note?.trim() ?? "";

  if (!body && !canEdit) {
    return null;
  }

  return (
    <section
      data-slot="rehearsal-leader-note"
      className={cn(
        "flex flex-col gap-2.5 rounded-[20px] bg-santuario-ouro-suave p-[18px]",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-bold tracking-[0.14em] text-santuario-ambar uppercase">
          Bilhete do líder{leaderName ? ` · ${leaderName}` : ""}
        </p>
        {canEdit && onEdit ? (
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex min-h-11 items-center rounded-full px-2 text-[11px] font-semibold text-santuario-pinho underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-santuario-pinho/50 focus-visible:outline-none"
          >
            {body ? "Editar" : "Escrever"}
          </button>
        ) : null}
      </div>

      {body ? (
        <p className="flex gap-2 text-[12px] leading-relaxed text-santuario-tinta">
          <StickyNoteIcon
            className="mt-0.5 size-4 shrink-0 text-santuario-terra"
            aria-hidden="true"
          />
          <span>{body}</span>
        </p>
      ) : (
        <p className="text-[12px] leading-relaxed text-santuario-tinta-suave">
          Nenhuma orientação escrita para este ensaio ainda.
        </p>
      )}

      {body ? (
        <p className="text-[11px] text-santuario-tinta-suave">
          Visível para {rosterCount > 0 ? `todos os ${rosterCount} do` : "o"}{" "}
          departamento neste ensaio.
        </p>
      ) : null}
    </section>
  );
}
