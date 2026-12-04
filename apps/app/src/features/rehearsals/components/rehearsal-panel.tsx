"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftIcon,
  BellRingIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  Loader2Icon,
  MapPinIcon,
  MoreHorizontalIcon,
  Music2Icon,
  PencilIcon,
  PlayIcon,
  Trash2Icon,
  UserCheckIcon,
} from "lucide-react";
import { toast } from "sonner";

import { updateRehearsalAction } from "@/app/actions/rehearsals";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  RehearsalAttendanceCard,
  attendanceLabel,
  nextAttendanceStatus,
  type AttendanceEntry,
  type AttendanceStatus,
} from "@/features/rehearsals/components/rehearsal-attendance-card";
import { RehearsalAlertsDialog } from "@/features/rehearsals/components/rehearsal-alerts-dialog";
import type { RehearsalAlertRuleRow } from "@/features/rehearsals/components/rehearsal-alerts-dialog";
import { RehearsalFormDialog } from "@/features/rehearsals/components/rehearsal-form-dialog";
import { RehearsalLeaderNote } from "@/features/rehearsals/components/rehearsal-leader-note";
import {
  RehearsalDeleteDialog,
  type RehearsalListItem,
} from "@/features/rehearsals/components/rehearsal-list";
import {
  SongChordsSheet,
  type SongChordsSheetSong,
} from "@/features/rehearsals/components/song-chords-sheet";
import {
  buildRehearsalPayload,
  formatAlertRuleSummary,
  formatRehearsalFullDate,
  formatRehearsalTimeRange,
  rehearsalSongCountLabel,
  toRehearsalFormValues,
  type RehearsalSongOption,
} from "@/features/rehearsals/lib/rehearsal-ui";
import { apiV1, ApiV1RequestError } from "@/lib/api-v1";
import { cn } from "@/lib/utils";

export type RehearsalPanelRehearsal = Omit<RehearsalListItem, "songs"> & {
  songs?: {
    songId: string;
    musicalKey?: string | null;
    notes?: string | null;
    song?: {
      id?: string;
      title: string;
      artist?: string | null;
      tone?: string | null;
      capo?: number | null;
      bpm?: number | null;
      chords?: string | null;
      lyrics?: string | null;
      collection?: string | null;
      tags?: string[] | null;
    } | null;
  }[];
};

type RehearsalPanelProps = {
  departmentId: string;
  departmentName: string;
  rehearsal: RehearsalPanelRehearsal;
  songs: RehearsalSongOption[];
  alertRules: RehearsalAlertRuleRow[];
  canUpdate: boolean;
  canDelete: boolean;
  canManageAlerts: boolean;
  /** Quadro de membros do departamento usado no cartão de presença. */
  roster?: AttendanceEntry[];
  /** Pessoa do usuário logado, para o atalho "Confirmar minha presença". */
  currentPersonId?: string | null;
  /** Só quem gerencia o ensaio pode marcar presença (regra da API v1). */
  canMarkAttendance?: boolean;
  /** Existe palco para abrir? Ensaios sem cifra no cronograma não têm. */
  stageHref?: string | null;
};

function buildStatusMap(entries: AttendanceEntry[]) {
  const map: Record<string, AttendanceStatus> = {};
  for (const entry of entries) {
    map[entry.personId] = entry.status;
  }
  return map;
}

/**
 * Estúdio do Ensaio — quadros D.6 (desktop) e 1.14 (mobile) do
 * `new-open-ministry.pen`.
 *
 * A tela combina o repertório que já existia com o cartão de presença da banda
 * ligado a `/rehearsals/{id}/attendance` e o bilhete do líder (descrição do
 * ensaio). A superfície escura usa os tokens `santuario-estudio-*`.
 */
export function RehearsalPanel({
  departmentId,
  departmentName,
  rehearsal,
  songs,
  alertRules,
  canUpdate,
  canDelete,
  canManageAlerts,
  roster = [],
  currentPersonId = null,
  canMarkAttendance = false,
  stageHref = null,
}: RehearsalPanelProps) {
  const router = useRouter();
  const [formOpen, setFormOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [selectedSong, setSelectedSong] = useState<SongChordsSheetSong | null>(
    null,
  );
  const [chordsOpen, setChordsOpen] = useState(false);
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null);
  const [removingSongId, setRemovingSongId] = useState<string | null>(null);
  const [removedSongIds, setRemovedSongIds] = useState<string[]>([]);
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>(
    () => buildStatusMap(roster),
  );
  const [savingPersonId, setSavingPersonId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const rosterSignature = roster
    .map((entry) => `${entry.personId}:${entry.status}`)
    .join("|");
  const [statusSignature, setStatusSignature] = useState(rosterSignature);

  // O servidor é a fonte da verdade: quando a presença recarregada muda, o
  // estado local acompanha (sobrevive a reload e a marcação de outra pessoa).
  if (rosterSignature !== statusSignature) {
    setStatusSignature(rosterSignature);
    setStatuses(buildStatusMap(roster));
  }

  const entries = useMemo(
    () => (rehearsal.songs ?? []).filter(
      (entry) => !removedSongIds.includes(entry.songId),
    ),
    [rehearsal.songs, removedSongIds],
  );
  const songsById = useMemo(() => new Map(songs.map((song) => [song.id, song])), [songs]);

  const attendanceEntries: AttendanceEntry[] = roster.map((entry) => ({
    ...entry,
    status: statuses[entry.personId] ?? entry.status,
  }));
  const presentCount = attendanceEntries.filter(
    (entry) => entry.status === "present",
  ).length;
  const myStatus = currentPersonId
    ? (attendanceEntries.find((entry) => entry.personId === currentPersonId)
        ?.status ?? null)
    : null;
  const leaderName =
    roster.find((entry) => entry.isLeader)?.name.split(/\s+/)[0] ?? null;

  const handleRemoveSong = async (entry: { songId: string }) => {
    if (!canUpdate || removingSongId) return;

    setRemovingSongId(entry.songId);

    try {
      const values = toRehearsalFormValues(rehearsal);
      values.songs = values.songs.filter(
        (song) =>
          song.songId !== entry.songId &&
          !removedSongIds.includes(song.songId),
      );
      const payload = buildRehearsalPayload(values);
      const result = await updateRehearsalAction(
        departmentId,
        rehearsal.id,
        payload,
      );

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      if (selectedSongId === entry.songId) {
        setSelectedSong(null);
        setSelectedSongId(null);
        setChordsOpen(false);
      }

      setRemovedSongIds((current) => [...current, entry.songId]);
      toast.success("Música removida do repertório.");
      startTransition(() => router.refresh());
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível remover a música. Tente novamente.",
      );
    } finally {
      setRemovingSongId(null);
    }
  };

  const persistAttendance = async (
    entry: AttendanceEntry,
    status: AttendanceStatus,
  ) => {
    const previous = statuses[entry.personId] ?? entry.status;

    setStatuses((current) => ({ ...current, [entry.personId]: status }));
    setSavingPersonId(entry.personId);

    try {
      await apiV1(`/rehearsals/${rehearsal.id}/attendance`, {
        method: "POST",
        json: { personId: entry.personId, status },
      });
      toast.success(`${entry.name}: ${attendanceLabel(status)}`);
      startTransition(() => router.refresh());
    } catch (error) {
      setStatuses((current) => ({ ...current, [entry.personId]: previous }));
      toast.error(
        error instanceof ApiV1RequestError
          ? error.message
          : "Não foi possível salvar a presença.",
      );
      if (error instanceof ApiV1RequestError && error.status === 403) {
        toast.error("Só a liderança do departamento marca presença.");
      }
    } finally {
      setSavingPersonId(null);
    }
  };

  const handleToggleAttendance = (entry: AttendanceEntry) => {
    if (!canMarkAttendance) return;
    void persistAttendance(entry, nextAttendanceStatus(entry.status));
  };

  const handleConfirmSelf = () => {
    const entry = attendanceEntries.find(
      (item) => item.personId === currentPersonId,
    );
    if (!entry) return;
    void persistAttendance(entry, "present");
  };

  const dateLabel = formatRehearsalFullDate(rehearsal.startsAt);
  const timeLabel = formatRehearsalTimeRange(
    rehearsal.startsAt,
    rehearsal.endsAt,
  );

  return (
    <div
      data-slot="rehearsal-studio"
      className="flex flex-col gap-4 rounded-[22px] border border-santuario-estudio-chip/70 bg-santuario-estudio-fundo p-4 text-santuario-estudio-tinta lg:p-6"
    >
      <div className="flex items-center justify-between gap-2 lg:hidden">
        <Link
          href={`/departments/${departmentId}`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-santuario-estudio-card px-3 text-[13px] font-semibold text-santuario-estudio-tinta focus-visible:ring-2 focus-visible:ring-santuario-menta/60 focus-visible:outline-none"
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          {departmentName}
        </Link>
        {attendanceEntries.length > 0 ? (
          <p className="inline-flex items-center gap-1.5 rounded-full bg-santuario-estudio-chip px-3 py-1.5 text-[11px] font-semibold text-santuario-menta">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-santuario-menta"
            />
            {presentCount}/{attendanceEntries.length} na sala
          </p>
        ) : null}
      </div>

      <header className="flex flex-col gap-4 rounded-[22px] bg-santuario-estudio-card p-4 lg:h-40 lg:flex-row lg:items-center lg:justify-between lg:p-5">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-semibold text-santuario-menta">
              Departamentos
              <span className="text-santuario-estudio-tinta-suave"> / </span>
              {departmentName}
              <span className="text-santuario-estudio-tinta-suave"> / </span>
              Ensaio
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-santuario-estudio-chip px-2.5 py-1 text-[11px] font-semibold tracking-[0.08em] text-santuario-ouro-sagrado uppercase">
              {dateLabel} · {timeLabel}
            </span>
          </div>
          <h1 className="font-santuario-display text-[22px] leading-tight text-santuario-estudio-tinta lg:text-[26px]">
            {rehearsal.title}
          </h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-santuario-estudio-tinta-suave">
            {rehearsal.location ? (
              <span className="inline-flex items-center gap-1.5">
                <MapPinIcon className="size-3.5" aria-hidden="true" />
                {rehearsal.location}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5">
              <Music2Icon className="size-3.5" aria-hidden="true" />
              {rehearsalSongCountLabel(entries.length)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canMarkAttendance && myStatus && myStatus !== "present" ? (
            <button
              type="button"
              onClick={handleConfirmSelf}
              disabled={savingPersonId !== null}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[12px] bg-santuario-ouro-sagrado px-4 text-[13px] font-bold text-santuario-estudio-fundo transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-santuario-ouro-sagrado/60 focus-visible:ring-offset-2 focus-visible:ring-offset-santuario-estudio-card focus-visible:outline-none disabled:opacity-70"
            >
              {savingPersonId === currentPersonId ? (
                <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <UserCheckIcon className="size-4" aria-hidden="true" />
              )}
              Confirmar minha presença
            </button>
          ) : null}
          {myStatus === "present" ? (
            <span className="inline-flex min-h-11 items-center gap-1.5 rounded-[12px] bg-santuario-estudio-chip px-4 text-[13px] font-semibold text-santuario-menta">
              <CheckCircle2Icon className="size-4" aria-hidden="true" />
              Presença confirmada
            </span>
          ) : null}
          {stageHref ? (
            <Link
              href={stageHref}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[12px] bg-santuario-estudio-chip px-4 text-[13px] font-semibold text-santuario-estudio-tinta transition-colors hover:bg-santuario-estudio-chip/80 focus-visible:ring-2 focus-visible:ring-santuario-menta/60 focus-visible:outline-none"
            >
              <PlayIcon className="size-4" aria-hidden="true" />
              Abrir Modo Palco
            </Link>
          ) : null}
          {canUpdate || canDelete || canManageAlerts ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Ações do ensaio"
                  className="size-11 rounded-[12px] text-santuario-estudio-tinta hover:bg-santuario-estudio-chip"
                >
                  <MoreHorizontalIcon className="size-5" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {canUpdate ? (
                  <DropdownMenuItem onClick={() => setFormOpen(true)}>
                    <PencilIcon aria-hidden="true" />
                    Editar ensaio
                  </DropdownMenuItem>
                ) : null}
                {canManageAlerts ? (
                  <DropdownMenuItem onClick={() => setAlertsOpen(true)}>
                    <BellRingIcon aria-hidden="true" />
                    Lembretes
                  </DropdownMenuItem>
                ) : null}
                {canDelete ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => setDeleteOpen(true)}
                    >
                      <Trash2Icon aria-hidden="true" />
                      Excluir ensaio
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </header>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_356px] lg:items-start">
        <aside className="flex flex-col gap-4 lg:col-start-2 lg:row-start-1">
          <RehearsalAttendanceCard
            entries={attendanceEntries}
            canMark={canMarkAttendance}
            savingPersonId={savingPersonId}
            onToggle={handleToggleAttendance}
            showQuorum
            departmentHref={`/departments/${departmentId}`}
          />

          <RehearsalLeaderNote
            note={rehearsal.description ?? null}
            leaderName={leaderName}
            rosterCount={attendanceEntries.length}
            canEdit={canUpdate}
            onEdit={() => setFormOpen(true)}
          />

          <section className="flex flex-col gap-2 rounded-[20px] bg-santuario-estudio-card p-[18px]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 font-santuario-display text-[15px] text-santuario-estudio-tinta">
                <BellRingIcon
                  className="size-4 text-santuario-estudio-tinta-suave"
                  aria-hidden="true"
                />
                Lembretes
              </h2>
              {canManageAlerts ? (
                <button
                  type="button"
                  onClick={() => setAlertsOpen(true)}
                  className="inline-flex min-h-11 items-center rounded-full px-2 text-[11px] font-semibold text-santuario-menta underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-santuario-menta/60 focus-visible:outline-none"
                >
                  Configurar
                </button>
              ) : null}
            </div>
            {alertRules.length === 0 ? (
              <p className="rounded-[12px] border border-dashed border-santuario-estudio-chip px-3 py-4 text-center text-[11px] text-santuario-estudio-tinta-suave">
                Nenhum lembrete configurado.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {alertRules.map((rule, index) => (
                  <li
                    key={rule.id ?? `${rule.label}-${index}`}
                    className="flex items-start gap-2"
                  >
                    <CheckCircle2Icon
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 size-3.5 shrink-0",
                        rule.enabled === false
                          ? "text-santuario-estudio-tinta-suave"
                          : "text-santuario-menta",
                      )}
                    />
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-santuario-estudio-tinta">
                        {rule.label}
                        {rule.enabled === false ? " · Inativo" : ""}
                      </p>
                      <p className="text-[11px] leading-snug text-santuario-estudio-tinta-suave">
                        {formatAlertRuleSummary(rule)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>

        <section className="flex min-w-0 flex-col gap-3 lg:col-start-1 lg:row-start-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-santuario-display text-[19px] leading-tight text-santuario-estudio-tinta lg:text-[20px]">
              Setlist do Ensaio
              <span className="ml-2 text-[11px] font-normal tracking-normal text-santuario-estudio-tinta-suave">
                {entries.length}{" "}
                {entries.length === 1 ? "faixa" : "faixas"}
              </span>
            </h2>
            {canUpdate ? (
              <button
                type="button"
                onClick={() => setFormOpen(true)}
                className="inline-flex min-h-11 items-center rounded-full px-2 text-[12px] font-semibold text-santuario-ouro-sagrado underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-santuario-ouro-sagrado/60 focus-visible:outline-none"
              >
                + Vincular música
              </button>
            ) : null}
          </div>

          {entries.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-[16px] border border-dashed border-santuario-estudio-chip px-4 py-8 text-center">
              <Music2Icon
                className="size-5 text-santuario-estudio-tinta-suave"
                aria-hidden="true"
              />
              <p className="text-[13px] font-semibold text-santuario-estudio-tinta">
                Nenhuma música no repertório
              </p>
              <p className="text-[11px] text-santuario-estudio-tinta-suave">
                {canUpdate
                  ? "Use “Editar ensaio” para vincular as músicas deste ensaio."
                  : "A liderança ainda não definiu as músicas deste ensaio."}
              </p>
            </div>
          ) : (
            <ol className="flex flex-col gap-2.5">
              {entries.map((entry, index) => {
                const song = entry.song ?? songsById.get(entry.songId);
                const tone = entry.musicalKey ?? song?.tone ?? null;
                const title = song?.title ?? "Música removida";
                const meta = [song?.artist, entry.notes]
                  .filter((value): value is string => Boolean(value))
                  .join(" · ");

                return (
                  <li key={entry.songId} className="flex items-stretch gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSong({
                          id: entry.songId,
                          title,
                          artist: song?.artist ?? null,
                          tone: song?.tone ?? null,
                          capo: entry.song?.capo ?? 0,
                          chords: entry.song?.chords ?? null,
                          lyrics: entry.song?.lyrics ?? null,
                          collection: entry.song?.collection ?? null,
                          tags: entry.song?.tags ?? null,
                          bpm: entry.song?.bpm ?? null,
                        });
                        setSelectedSongId(entry.songId);
                        setChordsOpen(true);
                      }}
                      aria-label={`Abrir cifra de ${title}`}
                      className="group flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-[16px] bg-santuario-estudio-card p-3 text-left transition-colors hover:bg-santuario-estudio-chip/50 focus-visible:ring-2 focus-visible:ring-santuario-menta/60 focus-visible:outline-none"
                    >
                      <span className="w-5 shrink-0 text-[12px] font-bold text-santuario-estudio-tinta-suave">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      {tone ? (
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-[11px] bg-santuario-estudio-chip font-santuario-mono text-[17px] font-bold text-santuario-ouro-sagrado">
                          {tone}
                          <span className="sr-only">Tom {tone}</span>
                        </span>
                      ) : null}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold text-santuario-estudio-tinta">
                          {title}
                        </span>
                        {meta ? (
                          <span className="mt-0.5 block truncate text-[11px] text-santuario-estudio-tinta-suave">
                            {meta}
                          </span>
                        ) : null}
                      </span>
                      <span className="hidden shrink-0 items-center gap-1 rounded-full bg-santuario-estudio-chip px-2.5 py-1.5 text-[11px] font-semibold text-santuario-menta sm:inline-flex">
                        Cifra
                        <ChevronRightIcon
                          className="size-3.5"
                          aria-hidden="true"
                        />
                      </span>
                    </button>

                    {canUpdate ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemoveSong(entry)}
                        disabled={removingSongId !== null}
                        aria-label={`Remover ${title} do repertório`}
                        title="Remover do repertório"
                        className="hidden size-11 shrink-0 rounded-[12px] text-santuario-estudio-tinta-suave hover:bg-santuario-estudio-chip hover:text-destructive sm:flex"
                      >
                        {removingSongId === entry.songId ? (
                          <Loader2Icon className="size-4 animate-spin" aria-hidden />
                        ) : (
                          <Trash2Icon className="size-4" aria-hidden />
                        )}
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>

      <SongChordsSheet
        song={selectedSong}
        open={chordsOpen}
        onOpenChange={setChordsOpen}
      />

      <RehearsalFormDialog
        departmentId={departmentId}
        songs={songs}
        rehearsal={rehearsal}
        open={formOpen}
        onOpenChange={setFormOpen}
        canEditSongs={canUpdate}
      />

      <RehearsalAlertsDialog
        departmentId={departmentId}
        departmentName={departmentName}
        rules={alertRules}
        open={alertsOpen}
        onOpenChange={setAlertsOpen}
        canManage={canManageAlerts}
      />

      <RehearsalDeleteDialog
        departmentId={departmentId}
        rehearsal={deleteOpen ? rehearsal : null}
        onOpenChange={setDeleteOpen}
        canDelete={canDelete}
        onDeleted={() => router.push(`/departments/${departmentId}`)}
      />
    </div>
  );
}
