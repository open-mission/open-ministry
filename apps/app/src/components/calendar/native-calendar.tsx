/** @deprecated Visual legado. Não usar como referência para novas telas; seguir DESIGN.md (Santuário). */
"use client";

import {
  useCallback,
  useEffect,
  type KeyboardEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  format,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
  subYears,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { fromZonedTime } from "date-fns-tz";
import {
  CalendarDaysIcon,
  CheckCircle2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleDashedIcon,
  Clock3Icon,
  MapPinIcon,
  Music2Icon,
  UsersIcon,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { createPreviewPrefetcher } from "@/components/calendar/calendar-event-preview-query";

import {
  buildFilterOptions,
  CalendarHeader,
  FilterPanelBody,
} from "@/components/calendar/calendar-header";
import {
  getItemAccent,
  getItemTypeLabel,
} from "@/components/calendar/calendar-item-style";
import { EventPreviewSheet } from "@/components/calendar/event-detail-dialog";
import { CalendarWindowStatus } from "@/components/calendar/calendar-window-status";
import { useCalendarWindow } from "@/components/calendar/use-calendar-window";
import {
  MobileAgendaView,
  type MobileAgendaViewMode,
} from "@/components/calendar/mobile-agenda-view";
import { CalendarAgendaView } from "@/components/calendar/views/calendar-agenda-view";
import { CalendarDayView } from "@/components/calendar/views/calendar-day-view";
import { CalendarMonthView } from "@/components/calendar/views/calendar-month-view";
import { CalendarWeekView } from "@/components/calendar/views/calendar-week-view";
import { CalendarYearView } from "@/components/calendar/views/calendar-year-view";
import { Button } from "@/components/ui/button";
import {
  AGENDA_WINDOW_DAYS,
  buildCalendarIcs,
  calendarDateKey,
  dedupeCalendarItems,
  formatCalendarDate,
  getCalendarRange,
  isCalendarItemInRange,
  type CalendarFilterType,
  type CalendarItem,
  type CalendarPreferences,
  type CalendarViewMode,
} from "@/lib/calendar";
import {
  buildCalendarSearchString,
  getCalendarDateFromKey,
  getCalendarFetchWindow,
} from "@/lib/calendar-window";
import type { DepartmentOption } from "@/lib/departments";
import { cn } from "@/lib/utils";

type NativeCalendarProps = {
  previewScope: string;
  initialItems: CalendarItem[];
  initialPreferences: CalendarPreferences;
  initialWindowKey?: string;
  initialDateKey?: string;
  initialViewMode?: CalendarViewMode;
  initialFilterType?: CalendarFilterType;
  initialDepartmentId?: string;
  initialLoadError?: boolean;
  organizationName?: string;
  canCreateEvent?: boolean;
  canCreateRehearsal?: boolean;
  canViewTeamAvailability?: boolean;
  canViewSchedules?: boolean;
  departments?: DepartmentOption[];
};

const MOBILE_QUERY = "(max-width: 767px)";
const CALENDAR_FALLBACK_DATE = new Date(0);
const WEEKDAY_LABELS_SUNDAY_FIRST = ["D", "S", "T", "Q", "Q", "S", "S"];
const WEEKDAY_LABELS_MONDAY_FIRST = ["S", "T", "Q", "Q", "S", "S", "D"];
const FULL_WEEKDAYS_SUNDAY_FIRST = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];
const FULL_WEEKDAYS_MONDAY_FIRST = [
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
  "Domingo",
];

function subscribeToMobile(callback: () => void) {
  const query = window.matchMedia(MOBILE_QUERY);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function getMobileSnapshot() {
  return window.matchMedia(MOBILE_QUERY).matches;
}

function getMobileServerSnapshot() {
  return false;
}

function useCurrentTime() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const update = () => setNow(new Date());
    update();
    const interval = window.setInterval(update, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  return now;
}

function filterByDepartment(
  items: CalendarItem[],
  selectedDepartmentId: string,
): CalendarItem[] {
  if (selectedDepartmentId === "all") return items;

  return items.filter((item) => {
    if (item.type === "event" || item.type === "birthday") {
      return item.metadata?.departmentIds?.includes(selectedDepartmentId);
    }
    if (item.type === "assignment") {
      return (
        item.metadata?.departmentId === selectedDepartmentId ||
        item.metadata?.departmentIds?.includes(selectedDepartmentId)
      );
    }
    if (item.type === "unavailability") {
      return item.metadata?.departmentIds?.includes(selectedDepartmentId) ?? false;
    }
    return true;
  });
}

function applyTypeFilter(
  items: CalendarItem[],
  filterType: CalendarFilterType,
): CalendarItem[] {
  if (filterType === "events") {
    return items.filter((item) => item.type === "event");
  }
  if (filterType === "assignments") {
    return items.filter((item) => item.type === "assignment");
  }
  if (filterType === "unavailabilities") {
    return items.filter((item) => item.type === "unavailability");
  }
  if (filterType === "birthdays") {
    return items.filter((item) => item.type === "birthday");
  }
  return dedupeCalendarItems(items);
}

function getDateAtCalendarNoon(date: Date, timeZone: string) {
  return fromZonedTime(`${format(date, "yyyy-MM-dd")}T12:00:00`, timeZone);
}

function shiftCalendarDateByPeriod(
  date: Date,
  viewMode: CalendarViewMode,
  direction: -1 | 1,
): Date {
  switch (viewMode) {
    case "month":
      return direction > 0 ? addMonths(date, 1) : subMonths(date, 1);
    case "week":
      return direction > 0 ? addWeeks(date, 1) : subWeeks(date, 1);
    case "day":
      return direction > 0 ? addDays(date, 1) : subDays(date, 1);
    case "year":
      return direction > 0 ? addYears(date, 1) : subYears(date, 1);
    case "agenda":
      return direction > 0
        ? addDays(date, AGENDA_WINDOW_DAYS)
        : subDays(date, AGENDA_WINDOW_DAYS);
    default:
      return date;
  }
}

function MiniCalendar({
  currentDate,
  now,
  items,
  timeZone,
  weekStartsOn,
  onSelectDate,
  onBrowsedMonthChange,
  onPrefetchMonth,
}: {
  currentDate: Date;
  now: Date | null;
  items: CalendarItem[];
  timeZone: string;
  weekStartsOn: 0 | 1;
  onSelectDate: (date: Date) => void;
  onBrowsedMonthChange?: (month: Date | null) => void;
  onPrefetchMonth?: (month: Date | null) => void;
}) {
  const currentDateKey = calendarDateKey(currentDate, timeZone);
  const derivedMonthAnchor = useMemo(() => {
    const dateKey = formatCalendarDate(currentDate, "yyyy-MM-dd", { timeZone });
    return new Date(`${dateKey}T12:00:00`);
  }, [currentDate, timeZone]);
  const [browsedMonth, setBrowsedMonth] = useState<{
    forDateKey: string;
    anchor: Date;
  } | null>(null);
  const monthAnchor =
    browsedMonth?.forDateKey === currentDateKey
      ? browsedMonth.anchor
      : derivedMonthAnchor;
  const firstGridDay = useMemo(
    () => startOfWeek(startOfMonth(monthAnchor), { weekStartsOn }),
    [monthAnchor, weekStartsOn],
  );
  const gridDays = useMemo(
    () => Array.from({ length: 42 }, (_, index) => addDays(firstGridDay, index)),
    [firstGridDay],
  );
  const [focusedDateKey, setFocusedDateKey] = useState<string | null>(null);
  const focusPending = useRef(false);
  const dayButtonRefs = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    if (!focusPending.current || !focusedDateKey) return;
    dayButtonRefs.current.get(focusedDateKey)?.focus();
    focusPending.current = false;
  }, [focusedDateKey, gridDays]);

  const eventCountByDay = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const key = calendarDateKey(item.startsAt, timeZone);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [items, timeZone]);

  const todayDateKey = now ? calendarDateKey(now, timeZone) : "";
  const weekdayLabels =
    weekStartsOn === 0
      ? WEEKDAY_LABELS_SUNDAY_FIRST
      : WEEKDAY_LABELS_MONDAY_FIRST;
  const fullWeekdays =
    weekStartsOn === 0
      ? FULL_WEEKDAYS_SUNDAY_FIRST
      : FULL_WEEKDAYS_MONDAY_FIRST;

  function handleDayKeyDown(event: KeyboardEvent<HTMLButtonElement>, day: Date) {
    const weekOffset = (day.getDay() - weekStartsOn + 7) % 7;
    let nextDate: Date | null = null;

    switch (event.key) {
      case "ArrowLeft":
        nextDate = addDays(day, -1);
        break;
      case "ArrowRight":
        nextDate = addDays(day, 1);
        break;
      case "ArrowUp":
        nextDate = addDays(day, -7);
        break;
      case "ArrowDown":
        nextDate = addDays(day, 7);
        break;
      case "Home":
        nextDate = addDays(day, -weekOffset);
        break;
      case "End":
        nextDate = addDays(day, 6 - weekOffset);
        break;
      case "PageUp":
        nextDate = subMonths(day, 1);
        break;
      case "PageDown":
        nextDate = addMonths(day, 1);
        break;
      default:
        return;
    }

    event.preventDefault();
    const nextDateKey = format(nextDate, "yyyy-MM-dd");
    focusPending.current = true;
    setFocusedDateKey(nextDateKey);

    if (
      nextDate.getMonth() !== monthAnchor.getMonth() ||
      nextDate.getFullYear() !== monthAnchor.getFullYear()
    ) {
      const nextAnchor = startOfMonth(nextDate);
      setBrowsedMonth({
        forDateKey: currentDateKey,
        anchor: nextAnchor,
      });
      onBrowsedMonthChange?.(nextAnchor);
    }
  }

  function shiftMonth(amount: number) {
    const nextAnchor = addMonths(startOfMonth(monthAnchor), amount);
    setBrowsedMonth({
      forDateKey: currentDateKey,
      anchor: nextAnchor,
    });
    onBrowsedMonthChange?.(nextAnchor);
  }

  return (
    <section aria-label="Navegação por data" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-heading text-sm font-semibold capitalize text-foreground">
          {format(monthAnchor, "MMMM yyyy", { locale: ptBR })}
        </h2>
        <div className="flex items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Mês anterior"
            className="size-8 rounded-lg"
            onClick={() => shiftMonth(-1)}
            onMouseEnter={() =>
              onPrefetchMonth?.(addMonths(startOfMonth(monthAnchor), -1))
            }
            onMouseLeave={() => onPrefetchMonth?.(null)}
            onFocus={() =>
              onPrefetchMonth?.(addMonths(startOfMonth(monthAnchor), -1))
            }
            onBlur={() => onPrefetchMonth?.(null)}
          >
            <ChevronLeftIcon className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Próximo mês"
            className="size-8 rounded-lg"
            onClick={() => shiftMonth(1)}
            onMouseEnter={() =>
              onPrefetchMonth?.(addMonths(startOfMonth(monthAnchor), 1))
            }
            onMouseLeave={() => onPrefetchMonth?.(null)}
            onFocus={() =>
              onPrefetchMonth?.(addMonths(startOfMonth(monthAnchor), 1))
            }
            onBlur={() => onPrefetchMonth?.(null)}
          >
            <ChevronRightIcon className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div
        role="grid"
        aria-label={`Dias de ${format(monthAnchor, "MMMM yyyy", { locale: ptBR })}`}
        className="grid grid-cols-7 gap-y-1 text-center"
      >
        <div role="row" className="contents">
          {weekdayLabels.map((label, index) => (
            <div
              key={`${label}-${index}`}
              role="columnheader"
              aria-label={fullWeekdays[index]}
              className="py-1 text-[11px] font-medium text-muted-foreground"
            >
              {label}
            </div>
          ))}
        </div>

        {Array.from({ length: 6 }, (_, row) => (
          <div key={row} role="row" className="contents">
            {gridDays.slice(row * 7, row * 7 + 7).map((day) => {
              const dayKey = format(day, "yyyy-MM-dd");
              const count = eventCountByDay.get(dayKey) ?? 0;
              const isInMonth = day.getMonth() === monthAnchor.getMonth();
              const isSelected = dayKey === currentDateKey;
              const isToday = dayKey === todayDateKey;
              const accessibleDate = format(day, "EEEE, d 'de' MMMM", {
                locale: ptBR,
              });

              return (
                <div
                  key={dayKey}
                  role="gridcell"
                  aria-selected={isSelected}
                  className="flex justify-center"
                >
                  <button
                    ref={(element) => {
                      if (element) dayButtonRefs.current.set(dayKey, element);
                      else dayButtonRefs.current.delete(dayKey);
                    }}
                    type="button"
                    aria-label={`${accessibleDate}${count ? `, ${count} ${count === 1 ? "compromisso" : "compromissos"}` : ""}`}
                    aria-current={isToday ? "date" : undefined}
                    aria-pressed={isSelected}
                    tabIndex={dayKey === (focusedDateKey ?? currentDateKey) ? 0 : -1}
                    onClick={() => {
                      setBrowsedMonth(null);
                      onBrowsedMonthChange?.(null);
                      onSelectDate(getDateAtCalendarNoon(day, timeZone));
                    }}
                    onKeyDown={(event) => handleDayKeyDown(event, day)}
                    className={cn(
                      "relative flex size-8 flex-col items-center justify-center rounded-lg text-xs tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                      isSelected && isToday
                        ? "bg-primary font-semibold text-primary-foreground ring-2 ring-primary/40 ring-offset-1 ring-offset-background"
                        : isSelected
                          ? "bg-primary font-semibold text-primary-foreground"
                          : isToday
                            ? "bg-primary/10 font-semibold text-primary ring-1 ring-primary/50"
                            : "text-foreground hover:bg-muted",
                      !isInMonth && !isSelected && !isToday && "text-muted-foreground/50",
                    )}
                  >
                    <span>{format(day, "d")}</span>
                    {count > 0 ? (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0.5 flex items-center gap-0.5"
                      >
                        {Array.from({ length: Math.min(count, 3) }, (_, index) => (
                          <span
                            key={index}
                            className={cn(
                              "size-1 rounded-full",
                              isSelected ? "bg-primary-foreground/80" : "bg-primary/70",
                            )}
                          />
                        ))}
                      </span>
                    ) : null}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

function UpcomingItems({
  now,
  items,
  timeZone,
  onSelectItem,
  onPrefetchItem,
  onOpenAgenda,
}: {
  now: Date | null;
  items: CalendarItem[];
  timeZone: string;
  onSelectItem: (item: CalendarItem) => void;
  onPrefetchItem?: (item: CalendarItem | null) => void;
  onOpenAgenda: () => void;
}) {
  const upcomingItems = useMemo(
    () =>
      dedupeCalendarItems(items)
        .filter((item) => now !== null && Date.parse(item.endsAt) >= now.getTime())
        .sort((left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt))
        .slice(0, 4),
    [items, now],
  );

  return (
    <section
      aria-label="Próximos compromissos"
      className="flex min-h-0 flex-1 flex-col gap-3 border-t border-border/70 pt-4"
    >
      <div className="flex shrink-0 items-center justify-between gap-2">
        <h2 className="font-heading text-sm font-semibold text-foreground">A seguir</h2>
        <button
          type="button"
          onClick={onOpenAgenda}
          className="min-h-8 rounded-md px-1 text-[11px] font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Ver agenda
        </button>
      </div>

      {upcomingItems.length === 0 ? (
        <div className="rounded-lg border border-dashed px-3 py-4 text-center">
          <CalendarDaysIcon className="mx-auto size-4 text-muted-foreground" aria-hidden="true" />
          <p className="mt-2 text-xs font-medium text-foreground">Sem próximos compromissos</p>
          <p className="mt-1 text-[11px] text-muted-foreground">Ajuste os filtros ou abra a agenda completa.</p>
        </div>
      ) : (
        <ul className="min-h-0 flex-1 divide-y divide-border/60 overflow-y-auto overscroll-contain pr-1">
          {upcomingItems.map((item) => {
            const isRehearsal =
              item.metadata?.eventKind === "rehearsal" || item.color === "purple";
            const summary = item.type === "event" ? item.scheduleSummary : undefined;
            const teamsLabel = summary
              ? summary.teamsAssigned === summary.teamsTotal
                ? `${summary.teamsTotal} equipes`
                : `${summary.teamsAssigned}/${summary.teamsTotal} equipes`
              : null;
            const statusLabel = summary
              ? summary.status === "complete"
                ? "Escala montada"
                : summary.status === "partial"
                  ? "Em montagem"
                  : "Sem escala"
              : null;
            const StatusIcon =
              summary?.status === "complete"
                ? CheckCircle2Icon
                : summary?.status === "partial"
                  ? Clock3Icon
                  : CircleDashedIcon;

            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectItem(item)}
                  onMouseEnter={() => onPrefetchItem?.(item)}
                  onMouseLeave={() => onPrefetchItem?.(null)}
                  onBlur={() => onPrefetchItem?.(null)}
                  onFocus={() => onPrefetchItem?.(item)}
                  aria-label={`Abrir detalhes de ${item.title}`}
                  className="flex min-h-14 w-full items-start gap-2.5 py-3 text-left outline-none transition-colors hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", getItemAccent(item))} />
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block truncate text-xs font-semibold text-foreground">
                      {item.title}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      {isRehearsal ? <Music2Icon className="size-3 shrink-0" aria-hidden="true" /> : null}
                      <span className="truncate">
                        {item.allDay
                          ? "Dia todo"
                          : formatCalendarDate(item.startsAt, "EEE, d MMM · HH:mm", {
                              timeZone,
                              locale: ptBR,
                            })}
                      </span>
                    </span>
                    {summary && teamsLabel && statusLabel ? (
                      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <UsersIcon className="size-3 shrink-0" aria-hidden="true" />
                          {teamsLabel}
                        </span>
                        <span className="flex items-center gap-1">
                          <StatusIcon className="size-3 shrink-0" aria-hidden="true" />
                          {statusLabel}
                        </span>
                      </span>
                    ) : null}
                    {item.location ? (
                      <span className="flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground">
                        <MapPinIcon className="size-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.location}</span>
                      </span>
                    ) : null}
                    <span className="sr-only">{getItemTypeLabel(item)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function NativeCalendarSidebar({
  currentDate,
  now,
  items,
  timeZone,
  weekStartsOn,
  onDateSelect,
  onBrowsedMonthChange,
  onPrefetchMonth,
  onItemSelect,
  onPrefetchItem,
  onOpenAgenda,
}: {
  currentDate: Date;
  now: Date | null;
  items: CalendarItem[];
  timeZone: string;
  weekStartsOn: 0 | 1;
  onDateSelect: (date: Date) => void;
  onBrowsedMonthChange?: (month: Date | null) => void;
  onPrefetchMonth?: (month: Date | null) => void;
  onItemSelect: (item: CalendarItem) => void;
  onPrefetchItem?: (item: CalendarItem | null) => void;
  onOpenAgenda: () => void;
}) {
  return (
    <aside className="hidden w-58 shrink-0 flex-col gap-5 border-r border-border/70 pr-4 md:min-h-0 xl:flex">
      <MiniCalendar
        currentDate={currentDate}
        now={now}
        items={items}
        timeZone={timeZone}
        weekStartsOn={weekStartsOn}
        onSelectDate={onDateSelect}
        onBrowsedMonthChange={onBrowsedMonthChange}
        onPrefetchMonth={onPrefetchMonth}
      />
      <UpcomingItems
        now={now}
        items={items}
        timeZone={timeZone}
        onSelectItem={onItemSelect}
        onPrefetchItem={onPrefetchItem}
        onOpenAgenda={onOpenAgenda}
      />
    </aside>
  );
}

export function NativeCalendar({
  previewScope,
  initialItems,
  initialPreferences,
  initialWindowKey,
  initialDateKey,
  initialViewMode,
  initialFilterType,
  initialDepartmentId,
  initialLoadError = false,
  organizationName,
  canCreateEvent = false,
  canCreateRehearsal = false,
  canViewTeamAvailability = false,
  canViewSchedules = false,
  departments = [],
}: NativeCalendarProps) {
  const queryClient = useQueryClient();
  const prefetcher = useMemo(
    () => createPreviewPrefetcher(queryClient, previewScope),
    [queryClient, previewScope],
  );
  useEffect(() => prefetcher.cancel, [prefetcher]);
  const handlePrefetchItem = prefetcher.schedule;
  const now = useCurrentTime();
  const preferences = initialPreferences;
  const [currentDateOverride, setCurrentDateOverride] = useState<Date | null>(() =>
    initialDateKey
      ? getCalendarDateFromKey(initialDateKey, initialPreferences.timezone)
      : null,
  );
  const hasResolvedDate = now !== null || currentDateOverride !== null;
  const currentDate = currentDateOverride ?? now ?? CALENDAR_FALLBACK_DATE;
  const setCurrentDate = useCallback(
    (nextDate: Date | ((previousDate: Date) => Date)) => {
      setCurrentDateOverride((previousDate) => {
        const baseDate = previousDate ?? now ?? CALENDAR_FALLBACK_DATE;
        return typeof nextDate === "function" ? nextDate(baseDate) : nextDate;
      });
    },
    [now],
  );
  const [chosenView, setChosenView] = useState<CalendarViewMode | null>(
    initialViewMode ?? null,
  );
  const [filterType, setFilterType] = useState<CalendarFilterType>(
    initialFilterType ?? "all",
  );
  const [selectedDepartmentId, setSelectedDepartmentId] = useState(() =>
    initialDepartmentId &&
    (initialDepartmentId === "all" ||
      departments.some((department) => department.id === initialDepartmentId))
      ? initialDepartmentId
      : "all",
  );
  const [sidebarBrowsedMonth, setSidebarBrowsedMonth] = useState<Date | null>(null);
  const [selectedItem, setSelectedItem] = useState<CalendarItem | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const isMobile = useSyncExternalStore(
    subscribeToMobile,
    getMobileSnapshot,
    getMobileServerSnapshot,
  );
  const viewMode = chosenView ?? (isMobile ? "agenda" : "month");
  const effectiveViewMode: CalendarViewMode =
    isMobile && viewMode === "day" ? "agenda" : viewMode;
  const mobileViewMode: MobileAgendaViewMode =
    effectiveViewMode === "day" ? "agenda" : effectiveViewMode;

  const activeWindow = useMemo(
    () =>
      getCalendarFetchWindow(
        effectiveViewMode,
        currentDate,
        preferences.weekStartsOn,
        preferences.timezone,
      ),
    [currentDate, effectiveViewMode, preferences.timezone, preferences.weekStartsOn],
  );

  const {
    activeItems,
    contextItems,
    isWindowLoading,
    isWindowRefreshing,
    isSlowLoad,
    isOffline,
    errorMessage,
    prefetchWindow,
    cancelPrefetchWindow,
    refetchActiveWindow,
  } = useCalendarWindow({
    previewScope,
    activeWindow,
    enabled: hasResolvedDate,
    now,
    preferences,
    browsedMonth: sidebarBrowsedMonth,
    enableSidebarContext: !isMobile,
    initialItems,
    initialWindowKey,
    initialLoadError,
  });

  useEffect(() => {
    if (!hasResolvedDate || typeof window === "undefined") return;
    const currentDateKey = calendarDateKey(currentDate, preferences.timezone);
    const todayKey = now ? calendarDateKey(now, preferences.timezone) : undefined;
    const search = buildCalendarSearchString(
      {
        view: chosenView,
        dateKey: currentDateKey,
        type: filterType,
        departmentId: selectedDepartmentId,
      },
      { todayKey },
    );
    if (window.location.search !== search) {
      window.history.replaceState(null, "", `${window.location.pathname}${search}`);
    }
  }, [
    chosenView,
    currentDate,
    filterType,
    hasResolvedDate,
    now,
    preferences.timezone,
    selectedDepartmentId,
  ]);

  const visibleRange = useMemo(
    () =>
      getCalendarRange(effectiveViewMode, currentDate, preferences.weekStartsOn),
    [currentDate, effectiveViewMode, preferences.weekStartsOn],
  );
  const visibleItems = useMemo(
    () =>
      activeItems.filter((item) =>
        isCalendarItemInRange(item, visibleRange, preferences.timezone),
      ),
    [activeItems, preferences.timezone, visibleRange],
  );
  const departmentVisibleItems = useMemo(
    () => filterByDepartment(visibleItems, selectedDepartmentId),
    [selectedDepartmentId, visibleItems],
  );
  const itemCounts = useMemo(
    () => ({
      total: dedupeCalendarItems(departmentVisibleItems).length,
      events: departmentVisibleItems.filter((item) => item.type === "event").length,
      assignments: departmentVisibleItems.filter((item) => item.type === "assignment").length,
      unavailabilities: departmentVisibleItems.filter((item) => item.type === "unavailability").length,
      birthdays: departmentVisibleItems.filter((item) => item.type === "birthday").length,
    }),
    [departmentVisibleItems],
  );
  const visibleFilteredItems = useMemo(
    () => applyTypeFilter(departmentVisibleItems, filterType),
    [departmentVisibleItems, filterType],
  );
  const navigationItems = useMemo(
    () => applyTypeFilter(filterByDepartment(contextItems, selectedDepartmentId), filterType),
    [contextItems, filterType, selectedDepartmentId],
  );
  const weekAssignmentsCount = useMemo(() => {
    if (!now) return 0;
    const currentWeek = getCalendarRange("week", now, preferences.weekStartsOn);
    return contextItems.filter(
      (item) =>
        item.type === "assignment" &&
        isCalendarItemInRange(item, currentWeek, preferences.timezone),
    ).length;
  }, [contextItems, now, preferences.timezone, preferences.weekStartsOn]);

  const handleViewChange = useCallback((view: CalendarViewMode) => {
    setChosenView(view);
  }, []);
  const handlePrev = useCallback(() => {
    cancelPrefetchWindow();
    setCurrentDate((previousDate) =>
      shiftCalendarDateByPeriod(previousDate, effectiveViewMode, -1),
    );
  }, [cancelPrefetchWindow, effectiveViewMode, setCurrentDate]);
  const handleNext = useCallback(() => {
    cancelPrefetchWindow();
    setCurrentDate((previousDate) =>
      shiftCalendarDateByPeriod(previousDate, effectiveViewMode, 1),
    );
  }, [cancelPrefetchWindow, effectiveViewMode, setCurrentDate]);
  const handlePrefetchPeriod = useCallback(
    (direction: -1 | 1) => {
      if (!hasResolvedDate) return;
      const targetDate = shiftCalendarDateByPeriod(
        currentDate,
        effectiveViewMode,
        direction,
      );
      const targetWindow = getCalendarFetchWindow(
        effectiveViewMode,
        targetDate,
        preferences.weekStartsOn,
        preferences.timezone,
      );
      prefetchWindow(targetWindow);
    },
    [
      currentDate,
      effectiveViewMode,
      hasResolvedDate,
      preferences.timezone,
      preferences.weekStartsOn,
      prefetchWindow,
    ],
  );
  const handlePrefetchPrev = useCallback(() => {
    handlePrefetchPeriod(-1);
  }, [handlePrefetchPeriod]);
  const handlePrefetchNext = useCallback(() => {
    handlePrefetchPeriod(1);
  }, [handlePrefetchPeriod]);
  const handlePrefetchSidebarMonth = useCallback(
    (month: Date | null) => {
      if (!month) {
        cancelPrefetchWindow();
        return;
      }
      if (!hasResolvedDate) return;
      const targetWindow = getCalendarFetchWindow(
        "month",
        month,
        preferences.weekStartsOn,
        preferences.timezone,
      );
      prefetchWindow(targetWindow);
    },
    [
      cancelPrefetchWindow,
      hasResolvedDate,
      preferences.timezone,
      preferences.weekStartsOn,
      prefetchWindow,
    ],
  );
  const handleToday = useCallback(() => {
    setSidebarBrowsedMonth(null);
    setCurrentDate(now ?? currentDate);
  }, [currentDate, now, setCurrentDate]);
  const handleSelectDate = useCallback(
    (date: Date) => {
      setSidebarBrowsedMonth(null);
      if (!isMobile) {
        setChosenView("day");
      }
      setCurrentDate(date);
    },
    [isMobile, setCurrentDate],
  );
  const handleMiniDateSelect = useCallback(
    (date: Date) => {
      setSidebarBrowsedMonth(null);
      setCurrentDate(date);
      if (effectiveViewMode === "month" || effectiveViewMode === "year") {
        setChosenView("day");
      }
    },
    [effectiveViewMode, setCurrentDate],
  );
  const handleSelectMonth = useCallback(
    (date: Date) => {
      setSidebarBrowsedMonth(null);
      setChosenView("month");
      setCurrentDate(date);
    },
    [setCurrentDate],
  );
  const handleOpenAgenda = useCallback(() => {
    setSidebarBrowsedMonth(null);
    setCurrentDate(now ?? currentDate);
    setChosenView("agenda");
  }, [currentDate, now, setCurrentDate]);
  const handleSelectItem = useCallback((item: CalendarItem) => {
    setSelectedItem(item);
    setIsDetailOpen(true);
  }, []);
  const handleResetFilters = useCallback(() => {
    setFilterType("all");
    setSelectedDepartmentId("all");
  }, []);
  const filterOptions = useMemo(
    () =>
      buildFilterOptions(
        {
          total: itemCounts.total,
          assignments: itemCounts.assignments,
          events: itemCounts.events,
          unavailabilities: itemCounts.unavailabilities,
          birthdays: itemCounts.birthdays,
        },
        canViewTeamAvailability,
      ),
    [canViewTeamAvailability, itemCounts],
  );
  const activeFilterOption = filterOptions.find(
    (option) => option.id === filterType,
  );
  const activeDepartment = departments.find(
    (department) => department.id === selectedDepartmentId,
  );
  const activeFilterCount =
    (filterType !== "all" ? 1 : 0) +
    (selectedDepartmentId !== "all" && activeDepartment ? 1 : 0);
  const handleExport = useCallback(() => {
    if (visibleFilteredItems.length === 0) {
      toast.info("Não há compromissos para exportar neste período.");
      return;
    }

    const ics = buildCalendarIcs(visibleFilteredItems, {
      timeZone: preferences.timezone,
      calendarName: "Agenda OpenMinistry",
    });
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "agenda-openministry.ics";
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Agenda exportada para o seu calendário.");
  }, [preferences.timezone, visibleFilteredItems]);

  return (
    <>
      <div
        aria-busy={now === null && currentDateOverride === null}
        className={cn(
          "flex min-h-0 flex-1 flex-col gap-3 md:gap-4",
          now === null && currentDateOverride === null && "invisible",
        )}
      >
        <div className="flex min-h-0 flex-1 flex-col md:hidden">
          <CalendarWindowStatus
            isLoading={isWindowLoading}
            isRefreshing={isWindowRefreshing}
            isSlow={isSlowLoad}
            isOffline={isOffline}
            errorMessage={errorMessage}
            onRetry={refetchActiveWindow}
          />
          <div
            aria-busy={isWindowLoading || undefined}
            className={cn(
              "flex min-h-0 flex-1 flex-col transition-opacity",
              isWindowLoading && "opacity-60",
            )}
          >
          <MobileAgendaView
            organizationName={organizationName}
            currentDate={currentDate}
            now={now}
            viewMode={mobileViewMode}
            items={visibleFilteredItems}
            filterType={filterType}
            selectedDepartmentId={selectedDepartmentId}
            departments={departments}
            weekStartsOn={preferences.weekStartsOn}
            timeZone={preferences.timezone}
            activeFilterLabel={
              filterType !== "all" ? activeFilterOption?.label : null
            }
            activeDepartmentName={activeDepartment?.name ?? null}
            activeFilterCount={activeFilterCount}
            filterContent={
              <FilterPanelBody
                filterOptions={filterOptions}
                filterType={filterType}
                departments={departments}
                selectedDepartmentId={selectedDepartmentId}
                compact={false}
                onFilterChange={setFilterType}
                onDepartmentChange={setSelectedDepartmentId}
              />
            }
            canCreateEvent={canCreateEvent}
            canCreateRehearsal={canCreateRehearsal}
            canViewSchedules={canViewSchedules}
            onViewChange={handleViewChange}
            onClearFilterType={() => setFilterType("all")}
            onClearDepartment={() => setSelectedDepartmentId("all")}
            onResetFilters={handleResetFilters}
            onPrev={handlePrev}
            onNext={handleNext}
            onPrefetchPrev={handlePrefetchPrev}
            onPrefetchNext={handlePrefetchNext}
            onCancelPrefetch={cancelPrefetchWindow}
            onToday={handleToday}
            onSelectDate={handleSelectDate}
            onSelectMonth={handleSelectMonth}
            onSelectItem={handleSelectItem}
            onPrefetchItem={handlePrefetchItem}
            onExport={handleExport}
          />
          </div>
        </div>

        <div className="hidden md:flex md:min-h-0 md:flex-1 md:flex-col md:gap-4">
          <CalendarHeader
            currentDate={currentDate}
            viewMode={viewMode}
            filterType={filterType}
            selectedDepartmentId={selectedDepartmentId}
            departments={departments}
            weekStartsOn={preferences.weekStartsOn}
            timeZone={preferences.timezone}
            totalCount={itemCounts.total}
            eventsCount={itemCounts.events}
            assignmentsCount={itemCounts.assignments}
            unavailabilitiesCount={itemCounts.unavailabilities}
            birthdaysCount={itemCounts.birthdays}
            weekAssignmentsCount={weekAssignmentsCount}
            canViewTeamAvailability={canViewTeamAvailability}
            canCreateEvent={canCreateEvent}
            canCreateRehearsal={canCreateRehearsal}
            canViewSchedules={canViewSchedules}
            showSidebarToggle
            onViewChange={handleViewChange}
            onFilterChange={setFilterType}
            onDepartmentChange={setSelectedDepartmentId}
            onPrev={handlePrev}
            onNext={handleNext}
            onPrefetchPrev={handlePrefetchPrev}
            onPrefetchNext={handlePrefetchNext}
            onCancelPrefetch={cancelPrefetchWindow}
            onToday={handleToday}
            onExport={handleExport}
          />

          <CalendarWindowStatus
            isLoading={isWindowLoading}
            isRefreshing={isWindowRefreshing}
            isSlow={isSlowLoad}
            isOffline={isOffline}
            errorMessage={errorMessage}
            onRetry={refetchActiveWindow}
          />

          <div className="flex min-w-0 gap-4 md:min-h-0 md:flex-1">
            <NativeCalendarSidebar
              currentDate={currentDate}
              now={now}
              items={navigationItems}
              timeZone={preferences.timezone}
              weekStartsOn={preferences.weekStartsOn}
              onDateSelect={handleMiniDateSelect}
              onBrowsedMonthChange={setSidebarBrowsedMonth}
              onPrefetchMonth={handlePrefetchSidebarMonth}
              onItemSelect={handleSelectItem}
              onPrefetchItem={handlePrefetchItem}
              onOpenAgenda={handleOpenAgenda}
            />

            <div
              aria-busy={isWindowLoading || undefined}
              className={cn(
                "min-w-0 flex-1 transition-opacity md:flex md:min-h-0 md:flex-col",
                isWindowLoading && "opacity-60",
              )}
            >
              {viewMode === "month" ? (
                <CalendarMonthView
                  currentDate={currentDate}
                  now={now}
                  items={visibleFilteredItems}
                  weekStartsOn={preferences.weekStartsOn}
                  timeZone={preferences.timezone}
                  onSelectDate={handleSelectDate}
                  onSelectItem={handleSelectItem}
                  onPrefetchItem={handlePrefetchItem}
                />
              ) : null}
              {viewMode === "week" ? (
                <CalendarWeekView
                  currentDate={currentDate}
                  now={now}
                  items={visibleFilteredItems}
                  weekStartsOn={preferences.weekStartsOn}
                  timeZone={preferences.timezone}
                  onSelectDate={handleSelectDate}
                  onSelectItem={handleSelectItem}
                  onPrefetchItem={handlePrefetchItem}
                />
              ) : null}
              {viewMode === "day" ? (
                <CalendarDayView
                  currentDate={currentDate}
                  items={visibleFilteredItems}
                  timeZone={preferences.timezone}
                  onSelectItem={handleSelectItem}
                  onPrefetchItem={handlePrefetchItem}
                  onSwitchToMonth={() => setChosenView("month")}
                />
              ) : null}
              {viewMode === "agenda" ? (
                <CalendarAgendaView
                  currentDate={currentDate}
                  items={visibleFilteredItems}
                  timeZone={preferences.timezone}
                  onSelectItem={handleSelectItem}
                  onPrefetchItem={handlePrefetchItem}
                  onToday={handleToday}
                />
              ) : null}
              {viewMode === "year" ? (
                <CalendarYearView
                  currentDate={currentDate}
                  now={now}
                  items={visibleFilteredItems}
                  weekStartsOn={preferences.weekStartsOn}
                  timeZone={preferences.timezone}
                  onSelectDate={handleSelectDate}
                  onSelectMonth={handleSelectMonth}
                />
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <EventPreviewSheet
        previewScope={previewScope}
        item={selectedItem}
        open={isDetailOpen}
        timeZone={preferences.timezone}
        onOpenChange={setIsDetailOpen}
      />
    </>
  );
}
