"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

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

const CALENDAR_WINDOW_STALE_TIME = 60_000;
const CALENDAR_WINDOW_GC_TIME = 10 * 60_000;
const SLOW_LOAD_THRESHOLD_MS = 2_000;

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
    queryKey: getCalendarWindowQueryKey(previewScope, activeWindow.key),
    queryFn: ({ signal }) => fetchCalendarWindow(activeWindow, signal),
    enabled: enabled && !isLegacyStaticMode,
    initialData: seedActiveWindow ? initialItems : undefined,
    initialDataUpdatedAt: seedActiveWindow ? initialDataTimestamp : undefined,
    staleTime: CALENDAR_WINDOW_STALE_TIME,
    gcTime: CALENDAR_WINDOW_GC_TIME,
    retry: initialLoadError ? 0 : 1,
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
    refetchActiveWindow,
  };
}

export type { CalendarViewMode };
