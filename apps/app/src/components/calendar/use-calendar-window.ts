"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  queryOptions,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";

import type {
  CalendarItem,
  CalendarPreferences,
  CalendarViewMode,
} from "@/lib/calendar";
import { getCalendarBundleV1 } from "@/lib/api-v1/calendar-endpoints";
import { getApiV1ErrorMessage } from "@/lib/api-v1/client";
import {
  doesWindowCover,
  getCalendarFetchWindow,
  getCalendarUpcomingWindow,
  getCalendarWindowQueryKey,
  getCalendarWindowQueryKeyPrefix,
  mergeCalendarItems,
  type CalendarFetchWindow,
} from "@/lib/calendar-window";

export const CALENDAR_WINDOW_STALE_TIME = 60_000;
export const CALENDAR_WINDOW_GC_TIME = 10 * 60_000;
export const CALENDAR_WINDOW_PREFETCH_DELAY_MS = 140;
const SLOW_LOAD_THRESHOLD_MS = 2_000;

type NavigatorWithConnection = Navigator & {
  connection?: {
    saveData?: boolean;
    effectiveType?: string;
  };
};

export function canPrefetchCalendarWindow(): boolean {
  if (typeof document !== "undefined" && document.hidden) {
    return false;
  }
  if (typeof navigator !== "undefined") {
    if (navigator.onLine === false) {
      return false;
    }
    const connection = (navigator as NavigatorWithConnection).connection;
    if (connection?.saveData) {
      return false;
    }
    const effectiveType = connection?.effectiveType?.toLowerCase();
    if (effectiveType === "slow-2g" || effectiveType === "2g") {
      return false;
    }
  }
  return true;
}

function subscribeToOnlineStatus(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() {
  return navigator.onLine;
}

function getOnlineServerSnapshot() {
  return true;
}

type UseCalendarWindowOptions = {
  previewScope: string;
  activeWindow: CalendarFetchWindow;
  enabled?: boolean;
  now: Date | null;
  preferences: CalendarPreferences;
  browsedMonth: Date | null;
  enableSidebarContext: boolean;
  initialItems: CalendarItem[];
  initialWindowKey?: string;
  initialLoadError?: boolean;
};

function formatCalendarLoadError(error: unknown): string {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return "Sem conexão com a internet. Não foi possível atualizar este período.";
  }
  return getApiV1ErrorMessage(
    error,
    "Não foi possível carregar os compromissos deste período.",
  );
}

async function fetchCalendarWindow(
  window: CalendarFetchWindow,
  signal?: AbortSignal,
): Promise<CalendarItem[]> {
  const response = await getCalendarBundleV1(
    {
      from: window.from,
      to: window.to,
      view: window.viewMode,
    },
    { signal },
  );
  return response.data?.items ?? [];
}

export function calendarWindowQueryOptions(
  previewScope: string,
  window: CalendarFetchWindow,
  options?: { staleTime?: number; retry?: number | boolean },
) {
  return queryOptions({
    queryKey: getCalendarWindowQueryKey(previewScope, window.key),
    queryFn: ({ signal }) => fetchCalendarWindow(window, signal),
    staleTime: options?.staleTime ?? CALENDAR_WINDOW_STALE_TIME,
    gcTime: CALENDAR_WINDOW_GC_TIME,
    retry: options?.retry ?? 1,
  });
}

export function createCalendarWindowPrefetcher(
  queryClient: QueryClient,
  previewScope: string,
  options?: { delayMs?: number },
) {
  const delayMs = options?.delayMs ?? CALENDAR_WINDOW_PREFETCH_DELAY_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function cancel() {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  }

  function schedule(
    targetWindow: CalendarFetchWindow | null,
    coveredBy: readonly (CalendarFetchWindow | null | undefined)[] = [],
  ) {
    cancel();
    if (!targetWindow || !previewScope) return;
    if (
      coveredBy.some(
        (existing) =>
          existing != null &&
          (existing.key === targetWindow.key ||
            doesWindowCover(existing, targetWindow)),
      )
    ) {
      return;
    }

    timer = setTimeout(() => {
      timer = undefined;
      if (!canPrefetchCalendarWindow()) return;
      const scopePrefix = getCalendarWindowQueryKeyPrefix(previewScope);
      if (queryClient.isFetching({ queryKey: scopePrefix }) >= 2) return;
      void queryClient.prefetchQuery(
        calendarWindowQueryOptions(previewScope, targetWindow),
      );
    }, delayMs);
  }

  return { schedule, cancel };
}

export function useCalendarWindow({
  previewScope,
  activeWindow,
  enabled = true,
  now,
  preferences,
  browsedMonth,
  enableSidebarContext,
  initialItems,
  initialWindowKey,
  initialLoadError = false,
}: UseCalendarWindowOptions) {
  const queryClient = useQueryClient();
  const [initialDataTimestamp] = useState(() => Date.now());
  const isOnline = useSyncExternalStore(
    subscribeToOnlineStatus,
    getOnlineSnapshot,
    getOnlineServerSnapshot,
  );
  const scopePrefix = useMemo(
    () => getCalendarWindowQueryKeyPrefix(previewScope),
    [previewScope],
  );

  // When a Server Action calls router.refresh() and delivers fresh initialItems
  // from the Server Component, invalidate cached windows within the active
  // scope so newly created or edited items appear across every visited period.
  const prevInitialItemsRef = useRef(initialItems);
  const prevScopeRef = useRef(previewScope);
  useEffect(() => {
    const itemsChanged = prevInitialItemsRef.current !== initialItems;
    const scopeChanged = prevScopeRef.current !== previewScope;
    if (!itemsChanged && !scopeChanged) return;
    prevInitialItemsRef.current = initialItems;
    prevScopeRef.current = previewScope;
    if (initialWindowKey && !initialLoadError) {
      queryClient.setQueryData(
        getCalendarWindowQueryKey(previewScope, initialWindowKey),
        initialItems,
      );
    }
    if (itemsChanged) {
      void queryClient.invalidateQueries({
        queryKey: scopePrefix,
        predicate: (query) => initialLoadError || query.queryKey.at(-1) !== initialWindowKey,
      });
    }
  }, [initialItems, initialLoadError, initialWindowKey, previewScope, queryClient, scopePrefix]);

  // Fallback for legacy callers that do not pass `initialWindowKey`.
  const isLegacyStaticMode = initialWindowKey === undefined;

  const seedActiveWindow =
    !isLegacyStaticMode &&
    !initialLoadError &&
    activeWindow.key === initialWindowKey;

  const activeQuery = useQuery({
    ...calendarWindowQueryOptions(previewScope, activeWindow, {
      retry: initialLoadError ? 0 : 1,
    }),
    enabled: enabled && !isLegacyStaticMode,
    initialData: seedActiveWindow ? initialItems : undefined,
    initialDataUpdatedAt: seedActiveWindow ? initialDataTimestamp : undefined,
  });

  const upcomingWindow = useMemo(() => {
    if (!enabled || !now || isLegacyStaticMode || !enableSidebarContext) {
      return null;
    }
    const candidate = getCalendarUpcomingWindow(
      now,
      preferences.weekStartsOn,
      preferences.timezone,
    );
    return doesWindowCover(activeWindow, candidate) ? null : candidate;
  }, [
    activeWindow,
    enabled,
    enableSidebarContext,
    isLegacyStaticMode,
    now,
    preferences.timezone,
    preferences.weekStartsOn,
  ]);

  const upcomingQuery = useQuery({
    queryKey: getCalendarWindowQueryKey(
      previewScope,
      upcomingWindow?.key ?? "__covered__",
    ),
    queryFn: ({ signal }) => fetchCalendarWindow(upcomingWindow!, signal),
    enabled: upcomingWindow !== null,
    staleTime: CALENDAR_WINDOW_STALE_TIME * 2,
    gcTime: CALENDAR_WINDOW_GC_TIME,
    retry: 1,
  });

  const sidebarMonthWindow = useMemo(() => {
    if (!enabled || !browsedMonth || isLegacyStaticMode || !enableSidebarContext) {
      return null;
    }
    const candidate = getCalendarFetchWindow(
      "month",
      browsedMonth,
      preferences.weekStartsOn,
      preferences.timezone,
    );
    if (doesWindowCover(activeWindow, candidate)) return null;
    if (upcomingWindow && doesWindowCover(upcomingWindow, candidate)) {
      return null;
    }
    return candidate;
  }, [
    activeWindow,
    browsedMonth,
    enabled,
    enableSidebarContext,
    isLegacyStaticMode,
    preferences.timezone,
    preferences.weekStartsOn,
    upcomingWindow,
  ]);

  const sidebarMonthQuery = useQuery({
    queryKey: getCalendarWindowQueryKey(
      previewScope,
      sidebarMonthWindow?.key ?? "__covered__",
    ),
    queryFn: ({ signal }) => fetchCalendarWindow(sidebarMonthWindow!, signal),
    enabled: sidebarMonthWindow !== null,
    staleTime: CALENDAR_WINDOW_STALE_TIME,
    gcTime: CALENDAR_WINDOW_GC_TIME,
    retry: 1,
  });

  const isWindowLoading =
    enabled &&
    !isLegacyStaticMode &&
    activeQuery.isPending &&
    activeQuery.isFetching;
  const isWindowRefreshing =
    enabled &&
    !isLegacyStaticMode &&
    !activeQuery.isPending &&
    activeQuery.isFetching;

  const [slowWindowKey, setSlowWindowKey] = useState<string | null>(null);
  useEffect(() => {
    if (!isWindowLoading) return;
    const key = activeWindow.key;
    const timer = window.setTimeout(() => {
      setSlowWindowKey(key);
    }, SLOW_LOAD_THRESHOLD_MS);
    return () => window.clearTimeout(timer);
  }, [isWindowLoading, activeWindow.key]);
  const isSlowLoad = isWindowLoading && slowWindowKey === activeWindow.key;

  const activeItems = useMemo(() => {
    if (isLegacyStaticMode) return initialItems;
    return activeQuery.data ?? [];
  }, [activeQuery.data, initialItems, isLegacyStaticMode]);

  const contextItems = useMemo(() => {
    if (isLegacyStaticMode) return initialItems;
    return mergeCalendarItems(
      activeQuery.data,
      upcomingWindow ? upcomingQuery.data : undefined,
      sidebarMonthWindow ? sidebarMonthQuery.data : undefined,
    );
  }, [
    activeQuery.data,
    initialItems,
    isLegacyStaticMode,
    sidebarMonthQuery.data,
    sidebarMonthWindow,
    upcomingQuery.data,
    upcomingWindow,
  ]);

  const activeErrorMessage = useMemo(() => {
    if (isLegacyStaticMode) return null;
    if (activeQuery.isError) {
      return formatCalendarLoadError(activeQuery.error);
    }
    if (initialLoadError && !activeQuery.data && !activeQuery.isFetching) {
      return "Não foi possível carregar os compromissos deste período.";
    }
    return null;
  }, [
    activeQuery.data,
    activeQuery.error,
    activeQuery.isError,
    activeQuery.isFetching,
    initialLoadError,
    isLegacyStaticMode,
  ]);

  const isOffline = !isOnline && Boolean(activeQuery.data);

  const windowPrefetcher = useMemo(
    () => createCalendarWindowPrefetcher(queryClient, previewScope),
    [previewScope, queryClient],
  );

  useEffect(() => {
    return () => {
      windowPrefetcher.cancel();
    };
  }, [activeWindow.key, windowPrefetcher]);

  const prefetchWindow = useCallback(
    (targetWindow: CalendarFetchWindow | null) => {
      if (!enabled || isLegacyStaticMode) {
        windowPrefetcher.cancel();
        return;
      }
      windowPrefetcher.schedule(targetWindow, [
        activeWindow,
        upcomingWindow,
        sidebarMonthWindow,
      ]);
    },
    [
      activeWindow,
      enabled,
      isLegacyStaticMode,
      sidebarMonthWindow,
      upcomingWindow,
      windowPrefetcher,
    ],
  );

  const cancelPrefetchWindow = useCallback(() => {
    windowPrefetcher.cancel();
  }, [windowPrefetcher]);

  const refetchActiveWindow = useCallback(() => {
    void activeQuery.refetch();
  }, [activeQuery]);

  return {
    activeItems,
    contextItems,
    isWindowLoading,
    isWindowRefreshing,
    isSlowLoad,
    isOffline,
    errorMessage: activeErrorMessage,
    isSidebarMonthLoading:
      Boolean(sidebarMonthWindow) && sidebarMonthQuery.isFetching,
    isUpcomingLoading: Boolean(upcomingWindow) && upcomingQuery.isFetching,
    prefetchWindow,
    cancelPrefetchWindow,
    refetchActiveWindow,
  };
}

export type { CalendarViewMode };
