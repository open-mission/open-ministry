"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { getOfflineDataV1 } from "@/lib/api-v1/core-endpoints";
import { getQueryClient } from "@/components/providers/query-provider";
import {
  canStartOfflineSync,
  clearOfflineStorage,
  createStoredOfflineBundle,
  getOfflineSyncGeneration,
  getOfflineIdentityKey,
  isOfflineSyncResponseCurrent,
  invalidateOfflineSyncs,
  LEGACY_OFFLINE_KEYS,
  OFFLINE_IDENTITY_KEY,
  OFFLINE_LAST_SYNC_KEY,
  OFFLINE_STORAGE_KEY,
  parseStoredOfflineBundle,
  readOfflineStorageItem,
  type OfflineIdentity,
} from "@/lib/offline-cache";
import type { OfflinePayload } from "@/lib/offline-types";

const SYNC_INTERVAL_MS = 10 * 60 * 1000;
const syncFlights = new Map<string, Promise<OfflinePayload | null>>();

export function useOfflineSync(
  identity: OfflineIdentity,
  { autoSync = true }: { autoSync?: boolean } = {},
) {
  const identityKey = getOfflineIdentityKey(identity);
  const identityRef = useRef(identityKey);
  const blockedIdentityKeyRef = useRef<string | null>(null);
  useEffect(() => {
    identityRef.current = identityKey;
    if (blockedIdentityKeyRef.current !== identityKey) {
      blockedIdentityKeyRef.current = null;
    }
    return () => { identityRef.current = ""; };
  }, [identityKey]);

  const [isOnline, setIsOnline] = useState(() =>
    typeof window === "undefined" ? true : navigator.onLine,
  );
  const [cached, setCached] = useState(() => ({
    identityKey,
    payload: null as OfflinePayload | null,
  }));
  const [syncingIdentityKey, setSyncingIdentityKey] = useState<string | null>(
    null,
  );
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const expiryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const offlineData = cached.identityKey === identityKey ? cached.payload : null;
  const isSyncing = syncingIdentityKey === identityKey;

  const syncNow = useCallback(async () => {
    if (!canStartOfflineSync({
      isBrowser: typeof window !== "undefined",
      isOnline: typeof navigator !== "undefined" && navigator.onLine,
      isIdentityBlocked: blockedIdentityKeyRef.current === identityKey,
    })) return false;

    const requestIdentityKey = identityKey;
    const requestGeneration = getOfflineSyncGeneration();
    const flightKey = `${requestGeneration}:${requestIdentityKey}`;
    setSyncingIdentityKey(requestIdentityKey);
    setLastSyncError(null);

    try {
      let flight = syncFlights.get(flightKey);
      if (!flight) {
        flight = getOfflineDataV1<OfflinePayload>({
          headers: { "Cache-Control": "no-cache" },
        })
          .then((response) => response.data)
          .catch((error: unknown) => {
            console.warn("Sincronização offline ignorada ou falhou:", error);
            return null;
          })
          .finally(() => syncFlights.delete(flightKey));
        syncFlights.set(flightKey, flight);
      }

      const bundle = await flight;
      if (!bundle) {
        if (identityRef.current === requestIdentityKey) {
          setLastSyncError("Não foi possível sincronizar os dados offline.");
        }
        return false;
      }

      if (!isOfflineSyncResponseCurrent({
        requestGeneration,
        currentGeneration: getOfflineSyncGeneration(),
        requestIdentityKey,
        currentIdentityKey: identityRef.current,
        storedIdentityKey: localStorage.getItem(OFFLINE_IDENTITY_KEY),
        payloadUserId: bundle.user.id,
        expectedUserId: identity.userId,
        payloadOrganizationId: bundle.user.organizationId,
        expectedOrganizationId: identity.organizationId,
      })) {
        return false;
      }

      const storedBundle = createStoredOfflineBundle(
        requestIdentityKey,
        bundle,
      );
      localStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(storedBundle));
      localStorage.setItem(OFFLINE_IDENTITY_KEY, requestIdentityKey);
      localStorage.setItem(OFFLINE_LAST_SYNC_KEY, String(Date.now()));
      setCached({ identityKey: requestIdentityKey, payload: bundle });
      return true;
    } catch (error) {
      console.warn("Sincronização offline ignorada ou falhou:", error);
      if (identityRef.current === requestIdentityKey) {
        setLastSyncError(
          error instanceof Error ? error.message : "Erro desconhecido",
        );
      }
      return false;
    } finally {
      if (identityRef.current === requestIdentityKey) {
        setSyncingIdentityKey(null);
      }
    }
  }, [identity.organizationId, identity.userId, identityKey]);

  useEffect(() => {
    let payload: OfflinePayload | null = null;
    try {
      const previousIdentityKey = readOfflineStorageItem(
        localStorage,
        OFFLINE_IDENTITY_KEY,
      );
      const storedBundle = parseStoredOfflineBundle(
        localStorage.getItem(OFFLINE_STORAGE_KEY),
        identityKey,
      );

      for (const key of LEGACY_OFFLINE_KEYS) localStorage.removeItem(key);

      if (previousIdentityKey && previousIdentityKey !== identityKey) {
        invalidateOfflineSyncs();
        getQueryClient().clear();
        localStorage.removeItem(OFFLINE_STORAGE_KEY);
        localStorage.removeItem(OFFLINE_LAST_SYNC_KEY);
      } else if (!storedBundle && localStorage.getItem(OFFLINE_STORAGE_KEY)) {
        localStorage.removeItem(OFFLINE_STORAGE_KEY);
        localStorage.removeItem(OFFLINE_LAST_SYNC_KEY);
      }

      localStorage.setItem(OFFLINE_IDENTITY_KEY, identityKey);
      payload = storedBundle?.payload ?? null;
    } catch {
      // Storage may be disabled.
    }
    queueMicrotask(() => {
      if (identityRef.current === identityKey) setCached({ identityKey, payload });
    });
  }, [identityKey]);

  useEffect(() => {
    if (!offlineData || typeof window === "undefined") return;

    const raw = localStorage.getItem(OFFLINE_STORAGE_KEY);
    const stored = parseStoredOfflineBundle(raw, identityKey);
    if (!stored) {
      queueMicrotask(() => {
        if (identityRef.current === identityKey) setCached({ identityKey, payload: null });
      });
      return;
    }

    const expireCache = () => {
      // A different tab may already have replaced this snapshot.
      const latest = localStorage.getItem(OFFLINE_STORAGE_KEY);
      if (latest === raw) {
        localStorage.removeItem(OFFLINE_STORAGE_KEY);
        localStorage.removeItem(OFFLINE_LAST_SYNC_KEY);
      }
      setCached({
        identityKey,
        payload: parseStoredOfflineBundle(latest, identityKey)?.payload ?? null,
      });
    };
    const checkExpiry = () => {
      if (stored.expiresAt <= Date.now()) expireCache();
    };
    const delay = Math.max(0, stored.expiresAt - Date.now());
    expiryTimeoutRef.current = setTimeout(checkExpiry, delay);
    const interval = setInterval(checkExpiry, 60_000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") checkExpiry();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (expiryTimeoutRef.current) clearTimeout(expiryTimeoutRef.current);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [identityKey, offlineData]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void syncNow();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    const initialSyncTimer = autoSync
      ? setTimeout(() => {
          if (!navigator.onLine) return;
          try {
            const lastSync = Number.parseInt(
              localStorage.getItem(OFFLINE_LAST_SYNC_KEY) ?? "0",
              10,
            );
            if (!Number.isFinite(lastSync) || Date.now() - lastSync >= SYNC_INTERVAL_MS) {
              void syncNow();
            }
          } catch {
            void syncNow();
          }
        }, 500)
      : undefined;

    return () => {
      if (initialSyncTimer) clearTimeout(initialSyncTimer);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [autoSync, syncNow]);

  useEffect(() => {
    const handleIdentityChanging = () => {
      blockedIdentityKeyRef.current = identityKey;
      invalidateOfflineSyncs();
      getQueryClient().clear();
      setCached({ identityKey, payload: null });
    };
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === OFFLINE_IDENTITY_KEY &&
        event.newValue !== identityKey
      ) {
        blockedIdentityKeyRef.current = identityKey;
        invalidateOfflineSyncs();
        getQueryClient().clear();
        setCached({ identityKey, payload: null });
      }
    };
    window.addEventListener(
      "offline-cache-identity-changing",
      handleIdentityChanging,
    );
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(
        "offline-cache-identity-changing",
        handleIdentityChanging,
      );
      window.removeEventListener("storage", handleStorage);
    };
  }, [identityKey]);

  return {
    isOnline,
    offlineData,
    isSyncing,
    lastSyncError,
    syncNow,
    hasCachedData: Boolean(offlineData),
  };
}

export { clearOfflineStorage };
