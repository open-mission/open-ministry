"use client";

import { clearOfflineStorage, invalidateOfflineSyncs } from "@/lib/offline-cache";
import { getQueryClient } from "@/components/providers/query-provider";

export function clearOfflineCacheForIdentityChange(): void {
  window.dispatchEvent(new Event("offline-cache-identity-changing"));
  invalidateOfflineSyncs();
  getQueryClient().clear();
  try {
    clearOfflineStorage(localStorage);
  } catch {
    // Storage may be disabled; the identity guard still prevents rendering it.
  }
}
