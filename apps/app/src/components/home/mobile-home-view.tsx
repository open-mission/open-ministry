import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRightIcon,
  CalendarDaysIcon,
  CheckSquare2Icon,
  ChevronRightIcon,
  ClipboardListIcon,
  MapPinIcon,
  Music2Icon,
} from "lucide-react";

import { AvailabilityReminderWidget } from "@/components/availability/availability-reminder-widget";
import { NoSchedulesArt } from "@/components/home/illustrations";
import { NotificationsCard, type NotificationItem } from "@/components/home/notifications-card";
import {
  LeaderScalesPanel,
  type MyServiceItem,
} from "@/components/home/leader-scales-panel";
import type {
  HomeAssignmentSummary,
  HomeEventSummary,
} from "@/components/home/home-types";
import { Button } from "@/components/ui/button";
import type { ModuleKey } from "@/lib/modules/types";
import type {
  LeaderCoverageData,
} from "@/features/home/lib/leader-coverage-types";
import {
  eventDateParts,
  formatEventFullDate,
  formatEventTimeRange,
  relativeDayLabel,
} from "@/lib/events";
import { cn } from "@/lib/utils";

export type MobileHomeViewProps = {
  organizationName: string;
  greeting: string;
  firstName: string;
  dateLabel?: string;
  hideHeader?: boolean;
  nextAssignment: HomeAssignmentSummary | null;
  featuredEvent: HomeEventSummary | null;
  canManageOwnAvailability: boolean;
  availability: { hasSaved: boolean } | null;
  canManageSchedules: boolean;
  leaderCoverage: LeaderCoverageData | null;
  myServices: MyServiceItem[];
  accessibleModuleKeys: ModuleKey[];
  notifications: NotificationItem[];
  events: HomeEventSummary[];
  tasksSlot: ReactNode;
  verseSlot: ReactNode;
};

type Shortcut = {
  href: string;
  shortLabel: string;
  tabletLabel: string;
  icon: typeof CalendarDaysIcon;
};

const HERO_SURFACE =
  "bg-linear-to-br from-santuario-hero-inicio to-santuario-hero-fim text-santuario-sobre-hero";
const HERO_KICKER =
  "text-[11px] font-semibold tracking-[0.14em] text-santuario-sobre-hero/75 uppercase";
const HERO_META = "text-xs text-santuario-sobre-hero/80";
const HERO_PRIMARY =
  "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[13px] bg-santuario-sobre-hero px-4 text-[13px] font-semibold text-santuario-sobre-hero-tinta transition-colors hover:bg-santuario-sobre-hero/90 focus-visible:ring-2 focus-visible:ring-santuario-sobre-hero focus-visible:outline-none";
const HERO_SECONDARY =
  "flex min-h-11 shrink-0 items-center justify-center rounded-[13px] border border-santuario-sobre-hero/25 bg-santuario-sobre-hero/10 px-4 text-[13px] font-semibold text-santuario-sobre-hero transition-colors hover:bg-santuario-sobre-hero/15 focus-visible:ring-2 focus-visible:ring-santuario-sobre-hero focus-visible:outline-none";

function HeroBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full bg-santuario-ambar-fundo px-2.5 py-1 text-[11px] font-bold text-santuario-ambar">
      {children}
    </span>
  );
}

function HeroCard({ assignment }: { assignment: HomeAssignmentSummary }) {
  const event = assignment.schedule.event;
  const parts = eventDateParts(event.startsAt);
  const relativeDay = relativeDayLabel(event.startsAt);

  return (
    <section
      aria-labelledby="home-mobile-hero-title"
      className={`flex h-full flex-col gap-3.5 rounded-[22px] p-5 ${HERO_SURFACE}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={HERO_KICKER}>
          {relativeDay ?? parts.weekday} ·{" "}
          {formatEventTimeRange(event.startsAt, event.endsAt)}
        </p>
        <HeroBadge>Sua escala</HeroBadge>
      </div>

      <div className="space-y-1">
        <h2
          id="home-mobile-hero-title"
          className="font-santuario-display text-[22px] leading-tight tracking-tight"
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
      </div>

      <div className="mt-auto flex gap-2 pt-1">
        <Link href={`/events/${event.id}`} className={HERO_PRIMARY}>
          Abrir minha escala
          <ArrowRightIcon className="size-4" aria-hidden="true" />
        </Link>
        <Link href="/schedules" className={HERO_SECONDARY}>
          Escalas
        </Link>
      </div>
    </section>
  );
}

function FeaturedEventCard({ event }: { event: HomeEventSummary }) {
  return (
    <section
      aria-labelledby="home-mobile-featured-title"
      className={`flex h-full flex-col gap-3.5 rounded-[22px] p-5 ${HERO_SURFACE}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={HERO_KICKER}>
          {formatEventFullDate(event.startsAt)} ·{" "}
          {formatEventTimeRange(event.startsAt, event.endsAt)}
        </p>
        <HeroBadge>Próximo encontro</HeroBadge>
      </div>

      <div className="space-y-1">
        <h2
          id="home-mobile-featured-title"
          className="font-santuario-display text-[22px] leading-tight tracking-tight"
        >
          {event.title}
        </h2>

        {event.location ? (
          <p className={`${HERO_META} flex items-center gap-1.5`}>
            <MapPinIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{event.location}</span>
          </p>
        ) : null}
      </div>

      <div className="mt-auto flex gap-2 pt-1">
        <Link href={`/events/${event.id}`} className={HERO_PRIMARY}>
          Ver detalhes
          <ArrowRightIcon className="size-4" aria-hidden="true" />
        </Link>
        <Link href="/calendar" className={HERO_SECONDARY}>
          Agenda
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
      aria-labelledby="home-mobile-first-steps-title"
      className={`relative flex h-full flex-col gap-3 overflow-hidden rounded-[22px] p-5 ${HERO_SURFACE}`}
    >
      <NoSchedulesArt
        withFrame
        className="pointer-events-none absolute -top-2 right-0 opacity-80"
      />
      <p className={`relative ${HERO_KICKER}`}>Primeiros passos</p>

      <h2
        id="home-mobile-first-steps-title"
        className="font-santuario-display text-[22px] leading-tight tracking-tight"
      >
        Nenhuma escala agendada ainda
      </h2>

      <p className={`${HERO_META} leading-relaxed`}>
        {canManageAvailability
          ? "Conte quando você costuma estar livre para servir."
          : "Acompanhe a agenda da igreja para não perder os próximos encontros."}
      </p>

      <div className="mt-auto flex gap-2 pt-1">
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

function Shortcuts({ shortcuts }: { shortcuts: Shortcut[] }) {
  return (
    <nav aria-label="Atalhos da home">
      <ul
        className={cn(
          "grid gap-2 md:grid-cols-2",
          shortcuts.length === 4 ? "grid-cols-4" : "grid-cols-3",
        )}
      >
        {shortcuts.map((shortcut, index) => {
          const Icon = shortcut.icon;
          const isSingleLabel = shortcut.shortLabel === shortcut.tabletLabel;

          return (
            <li
              key={shortcut.href}
              className={cn(
                shortcuts.length === 3 && index === 2 && "md:col-span-2",
              )}
            >
              <Link
                href={shortcut.href}
                className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-santuario-linha bg-santuario-cartao px-1 py-2 text-[11px] font-semibold text-santuario-tinta transition-colors hover:border-santuario-pinho/30 hover:text-santuario-pinho focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-12 md:flex-row md:justify-start md:gap-2 md:px-3 md:py-0 md:text-xs"
              >
                <Icon
                  className="size-4 shrink-0 text-santuario-pinho"
                  aria-hidden="true"
                />
                {isSingleLabel ? (
                  <span className="truncate">{shortcut.shortLabel}</span>
                ) : (
                  <>
                    <span className="truncate md:hidden">
                      {shortcut.shortLabel}
                    </span>
                    <span className="hidden truncate md:inline">
                      {shortcut.tabletLabel}
                    </span>
                  </>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function UpcomingEvents({ events }: { events: HomeEventSummary[] }) {
  return (
    <section
      aria-labelledby="home-mobile-events-title"
      className="flex flex-col gap-2"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="home-mobile-events-title"
          className="text-[11px] font-semibold tracking-[0.14em] text-santuario-tinta-suave uppercase"
        >
          Sua semana
        </h2>
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="h-9 min-h-9 px-2 text-xs font-semibold text-santuario-pinho hover:text-santuario-pinho"
        >
          <Link href="/calendar">
            Ver agenda
            <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
          </Link>
        </Button>
      </div>

      {events.length === 0 ? (
        <div className="flex flex-col items-start gap-2 rounded-2xl border border-santuario-linha bg-santuario-cartao p-4">
          <p className="font-santuario-display text-base text-santuario-tinta">
            Nenhum evento próximo
          </p>
          <p className="text-xs text-santuario-tinta-suave">
            Consulte a agenda para ver os encontros da igreja.
          </p>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="mt-1 min-h-11"
          >
            <Link href="/calendar">Agenda</Link>
          </Button>
        </div>
      ) : (
        <div className="flex flex-col divide-y divide-santuario-linha rounded-[18px] border border-santuario-linha bg-santuario-cartao">
          {events.map((event) => {
            const parts = eventDateParts(event.startsAt);

            return (
              <Link
                key={event.id}
                href={`/events/${event.id}`}
                className="flex min-h-11 items-center gap-3 px-3.5 py-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span
                  className="flex size-[42px] shrink-0 flex-col items-center justify-center rounded-[11px] bg-santuario-alabastro text-santuario-tinta"
                  aria-hidden="true"
                >
                  <span className="text-[11px] font-semibold tracking-[0.06em] text-santuario-tinta-suave uppercase">
                    {parts.weekday.slice(0, 3)}
                  </span>
                  <span className="font-santuario-display text-[15px] leading-none font-semibold tabular-nums">
                    {parts.day}
                  </span>
                </span>

                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="block truncate text-sm font-semibold text-santuario-tinta">
                    {event.title}
                  </span>
                  <span className="block truncate text-xs text-santuario-tinta-suave tabular-nums">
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

/**
 * Santuário Editorial — Início (< 1024px): saudação editorial, hero do
 * próximo culto, "Sua semana", atalhos táteis, disponibilidade, aviso da
 * liderança, versículo e tarefas em um ritmo vertical único.
 */
export function MobileHomeView({
  organizationName,
  greeting,
  firstName,
  dateLabel,
  hideHeader = false,
  nextAssignment,
  featuredEvent,
  canManageOwnAvailability,
  availability,
  canManageSchedules,
  leaderCoverage,
  myServices,
  accessibleModuleKeys,
  notifications,
  events,
  tasksSlot,
  verseSlot,
}: MobileHomeViewProps) {
  const shortcuts: Shortcut[] = [
    {
      href: "/schedules",
      shortLabel: "Escalas",
      tabletLabel: "Minhas escalas",
      icon: ClipboardListIcon,
    },
    {
      href: "/calendar",
      shortLabel: "Agenda",
      tabletLabel: "Agenda",
      icon: CalendarDaysIcon,
    },
    ...(accessibleModuleKeys.includes("music")
      ? [
          {
            href: "/songs",
            shortLabel: "Repertório",
            tabletLabel: "Repertório",
            icon: Music2Icon,
          },
        ]
      : []),
    {
      href: "/tasks",
      shortLabel: "Tarefas",
      tabletLabel: "Minhas tarefas",
      icon: CheckSquare2Icon,
    },
  ];

  const showAvailability =
    canManageOwnAvailability && availability !== null && !availability.hasSaved;

  return (
    <div className="flex flex-col gap-5">
      {hideHeader ? null : (
        <header className="space-y-0.5">
          <p className="truncate text-xs font-medium text-santuario-tinta-suave">
            {dateLabel ?? organizationName}
          </p>
          <h1 className="font-santuario-display text-[28px] leading-tight tracking-tight text-santuario-tinta">
            {greeting}, {firstName}
          </h1>
        </header>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-stretch">
        <div className="flex min-w-0 flex-col">
          {nextAssignment ? (
            <HeroCard assignment={nextAssignment} />
          ) : featuredEvent ? (
            <FeaturedEventCard event={featuredEvent} />
          ) : (
            <FirstStepsCard canManageAvailability={canManageOwnAvailability} />
          )}
        </div>

        <div className="flex min-w-0 flex-col justify-between gap-2.5">
          <Shortcuts shortcuts={shortcuts} />
          <div className="min-w-0">{verseSlot}</div>
        </div>
      </div>

      <UpcomingEvents events={events} />

      {showAvailability ? (
        <AvailabilityReminderWidget
          variant="home"
          hasSaved={availability.hasSaved}
          canManageAvailability={canManageOwnAvailability}
        />
      ) : null}

      {canManageSchedules && leaderCoverage ? (
        <LeaderScalesPanel
          services={leaderCoverage.services}
          volunteers={leaderCoverage.volunteers}
          myServices={myServices}
          canLead
        />
      ) : null}

      <NotificationsCard announcements={notifications} variant="mobile-strip" />

      <div className="min-w-0">{tasksSlot}</div>
    </div>
  );
}