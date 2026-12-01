import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRightIcon,
  ChevronRightIcon,
  MapPinIcon,
} from "lucide-react";

import { AvailabilityReminderWidget } from "@/components/availability/availability-reminder-widget";
import {
  CelebrationArt,
  NoSchedulesArt,
} from "@/components/home/illustrations";
import { birthdaysForCurrentMonth } from "@/components/home/birthdays-card";
import { buildWeekAttentionItems } from "@/components/home/week-attention-card";
import type {
  HomeAssignmentSummary,
  HomeEventSummary,
} from "@/components/home/home-types";
import { NotificationsCard, type NotificationItem } from "@/components/home/notifications-card";
import type { BirthdayEntry, CalendarDate } from "@/lib/birthdays";
import {
  eventDateParts,
  formatEventFullDate,
  formatEventTimeRange,
  relativeDayLabel,
  type DepartmentCoverage,
} from "@/lib/events";
import { getInitials } from "@/lib/format";

export type HomeOverview = {
  nextService: {
    eventId: string;
    title: string;
    startsAt: string;
    functionsTotal: number;
    functionsFilled: number;
    openSlots: number;
  } | null;
  team: { personId: string; name: string; role: string; avatarUrl: string | null }[];
  songs: { songId: string; title: string; key: string | null }[];
  membership: { joinedAt: string | null };
};

export type DesktopHomeViewProps = {
  overview?: HomeOverview | null;
  organizationName: string;
  greeting: string;
  firstName: string;
  dateLabel: string;
  nextAssignment: HomeAssignmentSummary | null;
  featuredEvent: HomeEventSummary | null;
  canManageOwnAvailability: boolean;
  availability: { hasSaved: boolean } | null;
  canManageSchedules: boolean;
  weekCoverage: DepartmentCoverage[];
  notifications: NotificationItem[];
  events: HomeEventSummary[];
  birthdays: BirthdayEntry[];
  today: CalendarDate;
  headerAction?: ReactNode;
  tasksSlot: ReactNode;
  verseSlot: ReactNode;
};

function tenureLabel(joinedAt: string | null): string | null {
  if (!joinedAt) return null;
  const start = new Date(joinedAt);
  if (Number.isNaN(start.getTime())) return null;
  const months = Math.max(
    1,
    Math.floor((Date.now() - start.getTime()) / (1000 * 60 * 60 * 24 * 30.44)),
  );
  if (months < 12) return `há ${months} ${months === 1 ? "mês" : "meses"}`;
  const years = Math.floor(months / 12);
  return `há ${years} ${years === 1 ? "ano" : "anos"}`;
}

const HERO_SURFACE =
  "bg-linear-to-br from-santuario-hero-inicio to-santuario-hero-fim text-santuario-sobre-hero";
const HERO_KICKER =
  "text-[11px] font-semibold tracking-[0.16em] text-santuario-sobre-hero/75 uppercase";
const HERO_META = "text-xs text-santuario-sobre-hero/80";
const HERO_PRIMARY =
  "inline-flex min-h-9 items-center justify-between gap-4 rounded-xl bg-santuario-sobre-hero px-4 text-[13px] font-semibold text-santuario-sobre-hero-tinta transition-colors hover:bg-santuario-sobre-hero/90 focus-visible:ring-2 focus-visible:ring-santuario-sobre-hero focus-visible:outline-none";
const HERO_SECONDARY =
  "inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-santuario-sobre-hero/25 bg-santuario-sobre-hero/10 px-3 text-[13px] font-semibold text-santuario-sobre-hero transition-colors hover:bg-santuario-sobre-hero/15 focus-visible:ring-2 focus-visible:ring-santuario-sobre-hero focus-visible:outline-none";

function HeroBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full bg-santuario-ambar-fundo px-2.5 py-1 text-[11px] font-bold text-santuario-ambar">
      {children}
    </span>
  );
}

function HeroCard({
  assignment,
  songs = [],
  slots = null,
}: {
  assignment: HomeAssignmentSummary;
  songs?: HomeOverview["songs"];
  slots?: HomeOverview["nextService"];
}) {
  const songsLine = songsSummaryLine(songs);
  const functionsLine = functionsSummaryLine(slots);
  const badgeLabel = slotsBadgeLabel(slots);
  const event = assignment.schedule.event;
  const parts = eventDateParts(event.startsAt);
  const relativeDay = relativeDayLabel(event.startsAt);

  return (
    <section
      aria-labelledby="home-desktop-hero-title"
      className={`relative flex flex-col gap-4 overflow-hidden rounded-2xl p-6 ${HERO_SURFACE}`}
    >
      <div className="pointer-events-none absolute top-1/2 right-4 hidden -translate-y-1/2 rounded-[11px] bg-santuario-sobre-hero/10 p-2 lg:block">
        <CelebrationArt />
      </div>

      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <p className={HERO_KICKER}>
          Próxima escala · {relativeDay ?? parts.weekday} ·{" "}
          {formatEventTimeRange(event.startsAt, event.endsAt)}
        </p>
        {badgeLabel ? (
          <HeroBadge>{badgeLabel}</HeroBadge>
        ) : (
          <HeroBadge>Sua função</HeroBadge>
        )}
      </div>

      <div className="relative flex flex-wrap items-end justify-between gap-4 lg:pr-44">
        <div className="min-w-0 space-y-1.5">
          <h2
            id="home-desktop-hero-title"
            className="font-santuario-display text-2xl leading-tight tracking-tight xl:text-[28px]"
          >
            {event.title}
          </h2>
          <p className={`${HERO_META} truncate`}>
            {assignment.department.name} · {assignment.function.name}
          </p>
          {event.location ? (
            <p className={`${HERO_META} flex items-center gap-1.5`}>
              <MapPinIcon className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{event.location}</span>
            </p>
          ) : null}
          {functionsLine || songsLine ? (
            <p className={HERO_META}>
              {[functionsLine, songsLine].filter(Boolean).join(" · ")}
            </p>
          ) : null}
        </div>
      </div>

      <div className="relative flex flex-wrap items-center gap-3 lg:pr-44">
        <Link href={`/events/${event.id}`} className={HERO_PRIMARY}>
          Abrir minha escala
          <ArrowRightIcon className="size-4" aria-hidden="true" />
        </Link>
        <Link href="/schedules" className={HERO_SECONDARY}>
          Ver todas as escalas
        </Link>
      </div>
    </section>
  );
}

function slotsBadgeLabel(slots: {
  openSlots: number;
} | null): string | null {
  if (!slots) return null;
  if (slots.openSlots === 0) return "Equipe completa";
  return `${slots.openSlots} ${slots.openSlots === 1 ? "vaga aberta" : "vagas abertas"}`;
}

function functionsSummaryLine(
  slots: { functionsTotal: number; functionsFilled: number } | null,
): string | null {
  if (!slots || slots.functionsTotal === 0) return null;
  return `${slots.functionsFilled} de ${slots.functionsTotal} funções preenchidas`;
}

function songsSummaryLine(songs: HomeOverview["songs"]): string | null {
  if (songs.length === 0) return null;
  const keys = songs
    .map((song) => song.key)
    .filter((key): key is string => Boolean(key));
  const count = `${songs.length} ${songs.length === 1 ? "música" : "músicas"} no repertório`;
  return keys.length > 0 ? `${count} (${keys.join(", ")})` : count;
}

function FeaturedEventCard({
  event,
  songs = [],
  slots = null,
}: {
  event: HomeEventSummary;
  songs?: HomeOverview["songs"];
  slots?: HomeOverview["nextService"];
}) {
  const songsLine = songsSummaryLine(songs);
  const functionsLine = functionsSummaryLine(slots);
  const badgeLabel = slotsBadgeLabel(slots);
  return (
    <section
      aria-labelledby="home-desktop-featured-title"
      className={`relative flex flex-col gap-4 overflow-hidden rounded-2xl p-6 ${HERO_SURFACE}`}
    >
      <div className="pointer-events-none absolute top-1/2 right-4 hidden -translate-y-1/2 rounded-[11px] bg-santuario-sobre-hero/10 p-2 lg:block">
        <CelebrationArt />
      </div>

      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <p className={HERO_KICKER}>
          Próximo encontro · {formatEventFullDate(event.startsAt)} ·{" "}
          {formatEventTimeRange(event.startsAt, event.endsAt)}
        </p>
        {badgeLabel ? (
          <HeroBadge>{badgeLabel}</HeroBadge>
        ) : (
          <HeroBadge>Próximo encontro</HeroBadge>
        )}
      </div>

      <div className="space-y-1.5">
        <h2
          id="home-desktop-featured-title"
          className="font-santuario-display text-2xl leading-tight tracking-tight xl:text-[28px]"
        >
          {event.title}
        </h2>
        {event.location ? (
          <p className={`${HERO_META} flex items-center gap-1.5`}>
            <MapPinIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{event.location}</span>
          </p>
        ) : null}
        {functionsLine || songsLine ? (
          <p className={HERO_META}>
            {[functionsLine, songsLine].filter(Boolean).join(" · ")}
          </p>
        ) : null}
      </div>

      <div className="relative flex flex-wrap items-center gap-3 lg:pr-44">
        <Link href={`/events/${event.id}`} className={HERO_PRIMARY}>
          Ver detalhes
          <ArrowRightIcon className="size-4" aria-hidden="true" />
        </Link>
        <Link href="/calendar" className={HERO_SECONDARY}>
          Abrir agenda
        </Link>
      </div>
    </section>
  );
}

function FirstStepsCard({
  canManageAvailability,
}: {
  canManageAvailability: boolean;
}) {
  return (
    <section
      aria-labelledby="home-desktop-first-steps-title"
      className={`relative flex flex-col gap-3 overflow-hidden rounded-2xl p-6 ${HERO_SURFACE}`}
    >
      <div className="pointer-events-none absolute top-1/2 right-4 hidden -translate-y-1/2 rounded-[11px] bg-santuario-sobre-hero/10 p-2 lg:block">
        <NoSchedulesArt />
      </div>
      <p className={`relative ${HERO_KICKER}`}>Primeiros passos</p>

      <h2
        id="home-desktop-first-steps-title"
        className="font-santuario-display text-2xl leading-tight tracking-tight"
      >
        Nenhuma escala agendada ainda
      </h2>

      <p className={`${HERO_META} max-w-md leading-relaxed`}>
        {canManageAvailability
          ? "Conte quando você costuma estar livre para servir e a liderança poderá contar com você nas próximas escalas."
          : "Acompanhe a agenda da igreja para não perder os próximos encontros."}
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <Link
          href={canManageAvailability ? "/availability" : "/calendar"}
          className={HERO_PRIMARY}
        >
          {canManageAvailability ? "Configurar disponibilidade" : "Abrir agenda"}
          <ArrowRightIcon className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

function SectionHeading({
  id,
  title,
  meta,
  href,
  linkLabel,
}: {
  id: string;
  title: string;
  meta?: ReactNode;
  href: string;
  linkLabel: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <h2
          id={id}
          className="font-santuario-display text-lg leading-tight font-semibold tracking-tight text-santuario-tinta"
        >
          {title}
        </h2>
        {meta}
      </div>
      <Link
        href={href}
        className="inline-flex min-h-6 shrink-0 items-center gap-1 text-[11px] font-semibold text-santuario-pinho hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {linkLabel}
        <ArrowRightIcon className="size-3" aria-hidden="true" />
      </Link>
    </div>
  );
}

function WeekAttention({ departments }: { departments: DepartmentCoverage[] }) {
  const items = buildWeekAttentionItems(departments).slice(0, 3);

  if (items.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="home-desktop-attention-title"
      className="rounded-2xl border border-santuario-linha bg-santuario-cartao"
    >
      <div className="flex items-center justify-between gap-3 border-b border-santuario-linha px-5 py-4">
        <div className="flex items-center gap-2">
          <h2
            id="home-desktop-attention-title"
            className="font-santuario-display text-lg leading-tight font-semibold tracking-tight text-santuario-tinta"
          >
            Atenção da semana
          </h2>
          <span className="text-[11px] font-semibold text-santuario-ambar tabular-nums">
            {items.length} {items.length === 1 ? "pendência" : "pendências"}
          </span>
        </div>
        <Link
          href="/schedules"
          className="inline-flex min-h-6 shrink-0 items-center gap-1 text-[11px] font-semibold text-santuario-pinho hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Gerenciar escalas
          <ArrowRightIcon className="size-3" aria-hidden="true" />
        </Link>
      </div>

      <div className="divide-y divide-santuario-linha">
        {items.map((item) => (
          <div
            key={`${item.departmentId}:${item.eventId}`}
            className="flex items-center gap-3 px-5 py-3"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-santuario-tinta">
                {item.departmentName} · {item.eventTitle}
              </p>
              <p className="truncate text-[11px] text-santuario-tinta-suave">
                Falta: {item.missingFunctions.join(", ")}
              </p>
            </div>
            <Link
              href={`/events/${item.eventId}`}
              className="inline-flex min-h-7 shrink-0 items-center rounded-full bg-santuario-ambar-fundo px-2.5 text-[11px] font-semibold text-santuario-ambar transition-colors hover:bg-santuario-ouro-suave focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              Preencher
            </Link>
          </div>
        ))}
      </div>
    </section>
  );
}

function UpcomingEvents({ events }: { events: HomeEventSummary[] }) {
  return (
    <section
      aria-labelledby="home-desktop-events-title"
      className="rounded-2xl border border-santuario-linha bg-santuario-cartao"
    >
      <div className="border-b border-santuario-linha px-5 py-4">
        <SectionHeading
          id="home-desktop-events-title"
          title="Próximos encontros da igreja"
          href="/calendar"
          linkLabel="Agenda completa"
        />
      </div>

      {events.length === 0 ? (
        <p className="px-5 py-4 text-xs leading-relaxed text-santuario-tinta-suave">
          Nenhum encontro agendado por enquanto. Consulte a agenda para
          acompanhar novidades.
        </p>
      ) : (
        <div className="divide-y divide-santuario-linha">
          {events.map((event) => {
            const parts = eventDateParts(event.startsAt);

            return (
              <Link
                key={event.id}
                href={`/events/${event.id}`}
                className="flex min-h-11 items-center gap-3 px-5 py-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span
                  className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl bg-santuario-alabastro text-santuario-pinho"
                  aria-hidden="true"
                >
                  <span className="font-santuario-display text-base leading-none font-semibold tabular-nums">
                    {parts.day}
                  </span>
                  <span className="mt-0.5 text-[11px] font-semibold tracking-[0.08em] uppercase">
                    {parts.monthShort}
                  </span>
                </span>

                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="block truncate text-sm font-semibold text-santuario-tinta">
                    {event.title}
                  </span>
                  <span className="block truncate text-[11px] text-santuario-tinta-suave tabular-nums">
                    {formatEventTimeRange(event.startsAt, event.endsAt)}
                    {event.location ? ` · ${event.location}` : ""}
                  </span>
                </span>

                <ChevronRightIcon
                  className="size-4 shrink-0 text-santuario-tinta-suave"
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

function BirthdaysFolio({
  entries,
  today,
}: {
  entries: BirthdayEntry[];
  today: CalendarDate;
}) {
  const monthEntries = birthdaysForCurrentMonth(entries, today);

  if (monthEntries.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="home-desktop-birthdays-title"
      className="flex flex-col gap-2"
    >
      <SectionHeading
        id="home-desktop-birthdays-title"
        title="Aniversariantes do mês"
        href="/birthdays"
        linkLabel="Ver todos"
      />

      <ul className="flex flex-col gap-2">
        {monthEntries.map((entry) => (
          <li key={entry.personId} className="flex items-center gap-2.5">
            <span
              className="flex size-7 shrink-0 items-center justify-center rounded-full bg-santuario-ouro-suave text-[11px] font-semibold text-santuario-ambar"
              aria-hidden="true"
            >
              {getInitials(entry.name)}
            </span>
            <span className="min-w-0 flex-1 truncate text-xs font-semibold text-santuario-tinta">
              {entry.name}
            </span>
            <span className="shrink-0 text-[11px] text-santuario-tinta-suave tabular-nums">
              {entry.day}/{entry.month}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Santuário Editorial — Início (>= 1024px): cabeçalho editorial, hero do
 * próximo culto, atenção da semana para a liderança e um fólio pastoral à
 * direita com versículo, tarefas, avisos e aniversariantes.
 */
export function DesktopHomeView({
  organizationName,
  greeting,
  firstName,
  dateLabel,
  overview = null,
  nextAssignment,
  featuredEvent,
  canManageOwnAvailability,
  availability,
  canManageSchedules,
  weekCoverage,
  notifications,
  events,
  birthdays,
  today,
  headerAction,
  tasksSlot,
  verseSlot,
}: DesktopHomeViewProps) {
  const showAvailability =
    canManageOwnAvailability && availability !== null && !availability.hasSaved;
  const hasNotifications = notifications.length > 0;
  const hasBirthdays = birthdaysForCurrentMonth(birthdays, today).length > 0;
  const tenure = tenureLabel(overview?.membership?.joinedAt ?? null);

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-santuario-tinta-suave uppercase">
            {dateLabel} · {organizationName}
          </p>
          <h1 className="font-santuario-display text-[30px] leading-tight tracking-tight text-santuario-tinta">
            {greeting}, {firstName}
          </h1>
          {tenure ? (
            <p className="text-[11px] font-medium text-santuario-tinta-suave">
              Você serve nesta igreja {tenure}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {showAvailability ? (
            <AvailabilityReminderWidget
              variant="desktop-pill"
              hasSaved={availability.hasSaved}
              canManageAvailability={canManageOwnAvailability}
            />
          ) : null}
          {headerAction}
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-[minmax(0,1fr)_316px] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:gap-8">
        <div className="flex min-w-0 flex-col gap-6">
          {nextAssignment ? (
            <HeroCard
              assignment={nextAssignment}
              songs={
                overview?.nextService?.eventId ===
                nextAssignment.schedule.event.id
                  ? overview.songs
                  : []
              }
              slots={
                overview?.nextService?.eventId ===
                nextAssignment.schedule.event.id
                  ? overview.nextService
                  : null
              }
            />
          ) : featuredEvent ? (
            <FeaturedEventCard
              event={featuredEvent}
              songs={
                overview?.nextService?.eventId === featuredEvent.id
                  ? overview.songs
                  : []
              }
              slots={
                overview?.nextService?.eventId === featuredEvent.id
                  ? overview.nextService
                  : null
              }
            />
          ) : (
            <FirstStepsCard canManageAvailability={canManageOwnAvailability} />
          )}

          {canManageSchedules ? (
            <WeekAttention departments={weekCoverage} />
          ) : null}

          <UpcomingEvents events={events} />
        </div>

        <aside className="flex min-w-0 flex-col divide-y divide-santuario-linha rounded-2xl border border-santuario-linha bg-santuario-alabastro p-5">
          <div className="py-4 first:pt-0 last:pb-0">{verseSlot}</div>
          <div className="py-4 first:pt-0 last:pb-0">{tasksSlot}</div>
          {hasNotifications ? (
            <div className="py-4 first:pt-0 last:pb-0">
              <NotificationsCard
                announcements={notifications}
                variant="folio"
              />
            </div>
          ) : null}
          {hasBirthdays ? (
            <div className="py-4 first:pt-0 last:pb-0">
              <BirthdaysFolio entries={birthdays} today={today} />
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}