"use client";

import Image from "next/image";
import Link from "next/link";
import { Loader2Icon, UsersIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export type AttendanceStatus = "present" | "absent" | "pending";

export type AttendanceEntry = {
  personId: string;
  name: string;
  avatarUrl: string | null;
  functionLabel: string;
  isLeader: boolean;
  status: AttendanceStatus;
};

const STATUS_ORDER: AttendanceStatus[] = ["pending", "present", "absent"];

const STATUS_LABEL: Record<AttendanceStatus, string> = {
  present: "Na sala",
  absent: "Ausente",
  pending: "A caminho",
};

const STATUS_TOGGLE_LABEL: Record<AttendanceStatus, string> = {
  present: "marcar ausente",
  absent: "marcar a caminho",
  pending: "marcar na sala",
};

const STATUS_DOT: Record<AttendanceStatus, string> = {
  present: "bg-santuario-menta",
  pending: "bg-santuario-ouro-sagrado",
  absent: "bg-santuario-terra",
};

const STATUS_TEXT: Record<AttendanceStatus, string> = {
  present: "text-santuario-menta",
  pending: "text-santuario-ouro-sagrado",
  absent: "text-santuario-estudio-tinta",
};

export function nextAttendanceStatus(status: AttendanceStatus) {
  const index = STATUS_ORDER.indexOf(status);
  return STATUS_ORDER[(index + 1) % STATUS_ORDER.length];
}

export function attendanceLabel(status: AttendanceStatus) {
  return STATUS_LABEL[status];
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return `${first}${last}`.toUpperCase();
}

/**
 * Cartão "Presença da Banda" dos quadros D.6 (desktop) e 1.14 (mobile).
 *
 * A lista é o quadro de membros do departamento do ensaio; o estado vem de
 * `/rehearsals/{id}/attendance`. Só quem gerencia o ensaio alterna o estado —
 * a API recusa marcação de quem não lidera (`assertCanManageRehearsal`).
 */
export function RehearsalAttendanceCard({
  entries,
  canMark,
  savingPersonId,
  onToggle,
  showQuorum = true,
  departmentHref,
  className,
}: {
  entries: AttendanceEntry[];
  canMark: boolean;
  savingPersonId: string | null;
  onToggle: (entry: AttendanceEntry) => void;
  showQuorum?: boolean;
  departmentHref: string;
  className?: string;
}) {
  const total = entries.length;
  const present = entries.filter((entry) => entry.status === "present").length;

  return (
    <section
      data-slot="rehearsal-attendance-card"
      aria-labelledby="rehearsal-attendance-title"
      className={cn(
        "flex flex-col gap-3 rounded-[20px] bg-santuario-estudio-card p-[18px]",
        className,
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="rehearsal-attendance-title"
          className="font-santuario-display text-[18px] leading-tight text-santuario-estudio-tinta"
        >
          Presença da Banda
        </h2>
        {showQuorum && total > 0 ? (
          <p className="inline-flex items-center gap-1.5 rounded-full bg-santuario-estudio-chip px-2.5 py-1 text-[11px] font-semibold text-santuario-menta">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-santuario-menta"
            />
            {present} de {total} na sala
          </p>
        ) : null}
      </header>

      {total === 0 ? (
        <div className="rounded-[12px] border border-dashed border-santuario-estudio-chip px-3 py-4">
          <p className="flex items-center gap-2 text-[13px] font-semibold text-santuario-estudio-tinta">
            <UsersIcon
              className="size-4 text-santuario-estudio-tinta-suave"
              aria-hidden="true"
            />
            Ninguém escalado neste ensaio
          </p>
          <p className="mt-1 text-[11px] leading-snug text-santuario-estudio-tinta-suave">
            A presença aparece para quem faz parte do departamento. Adicione
            pessoas à equipe para acompanhar a banda aqui.
          </p>
          <Link
            href={departmentHref}
            className="mt-2 inline-flex min-h-11 items-center text-[11px] font-semibold text-santuario-menta underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-santuario-menta/60 focus-visible:outline-none"
          >
            Abrir o departamento
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {entries.map((entry) => {
            const saving = savingPersonId === entry.personId;
            const row = (
              <>
                <span className="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-santuario-estudio-chip text-[11px] font-semibold text-santuario-estudio-tinta">
                  {entry.avatarUrl ? (
                    <Image
                      src={entry.avatarUrl}
                      alt=""
                      width={32}
                      height={32}
                      className="size-8 object-cover"
                    />
                  ) : (
                    initials(entry.name)
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-santuario-estudio-tinta">
                    {entry.name}
                  </span>
                  <span className="block truncate text-[11px] text-santuario-estudio-tinta-suave">
                    {entry.functionLabel}
                  </span>
                </span>
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-santuario-estudio-chip px-2 py-1 text-[11px] font-semibold",
                    STATUS_TEXT[entry.status],
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-1.5 rounded-full",
                      STATUS_DOT[entry.status],
                    )}
                  />
                  {saving ? (
                    <Loader2Icon
                      className="size-3 animate-spin"
                      aria-hidden="true"
                    />
                  ) : null}
                  {STATUS_LABEL[entry.status]}
                </span>
              </>
            );

            return (
              <li key={entry.personId}>
                {canMark ? (
                  <button
                    type="button"
                    onClick={() => onToggle(entry)}
                    disabled={saving}
                    aria-label={`${entry.name}, ${entry.functionLabel}: ${STATUS_LABEL[entry.status]}. Tocar para ${STATUS_TOGGLE_LABEL[entry.status]}.`}
                    className="flex min-h-12 w-full items-center gap-2.5 rounded-[12px] bg-santuario-estudio-fundo px-2.5 py-2 text-left transition-colors hover:bg-santuario-estudio-chip/60 focus-visible:ring-2 focus-visible:ring-santuario-menta/60 focus-visible:outline-none disabled:opacity-70"
                  >
                    {row}
                  </button>
                ) : (
                  <div className="flex min-h-12 w-full items-center gap-2.5 rounded-[12px] bg-santuario-estudio-fundo px-2.5 py-2">
                    {row}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {total > 0 ? (
        <p className="text-[11px] leading-snug text-santuario-estudio-tinta-suave">
          {canMark
            ? "Toque em uma pessoa para alternar: a caminho → na sala → ausente."
            : "A liderança do departamento marca a presença deste ensaio."}
        </p>
      ) : null}
    </section>
  );
}
