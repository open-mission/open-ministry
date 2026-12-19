import type { OfflinePayload } from "@/lib/offline-types";

export const OFFLINE_STORAGE_KEY = "openministry_offline_bundle_v3";
export const OFFLINE_IDENTITY_KEY = "openministry_offline_identity_v2";
export const OFFLINE_LAST_SYNC_KEY = "openministry_offline_last_sync_v2";
export const LEGACY_OFFLINE_KEYS = [
  "openministry_offline_bundle_v2",
  "openministry_offline_bundle",
  "openministry_offline_last_sync",
] as const;
export const OFFLINE_BUNDLE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

let offlineSyncGeneration = 0;

export function getOfflineSyncGeneration(): number {
  return offlineSyncGeneration;
}

export function invalidateOfflineSyncs(): void {
  offlineSyncGeneration += 1;
}

export function canStartOfflineSync({
  isBrowser,
  isOnline,
  isIdentityBlocked,
}: {
  isBrowser: boolean;
  isOnline: boolean;
  isIdentityBlocked: boolean;
}): boolean {
  return isBrowser && isOnline && !isIdentityBlocked;
}

export function isOfflineSyncResponseCurrent({
  requestGeneration,
  currentGeneration,
  requestIdentityKey,
  currentIdentityKey,
  storedIdentityKey,
  payloadUserId,
  expectedUserId,
  payloadOrganizationId,
  expectedOrganizationId,
}: {
  requestGeneration: number;
  currentGeneration: number;
  requestIdentityKey: string;
  currentIdentityKey: string;
  storedIdentityKey: string | null;
  payloadUserId: string;
  expectedUserId: string;
  payloadOrganizationId: string;
  expectedOrganizationId: string;
}): boolean {
  return (
    currentGeneration === requestGeneration &&
    storedIdentityKey === requestIdentityKey &&
    currentIdentityKey === requestIdentityKey &&
    payloadUserId === expectedUserId &&
    payloadOrganizationId === expectedOrganizationId
  );
}

export function readOfflineStorageItem(
  storage: Pick<Storage, "getItem">,
  key: string,
): string | null {
  try {
    return storage.getItem(key);
  } catch {
    // Storage can be unavailable when the browser disables persistence.
    return null;
  }
}

export type OfflineIdentity = {
  userId: string;
  organizationId: string;
  sessionId: string;
  impersonating: boolean;
};

export type StoredOfflineBundle = {
  identityKey: string;
  expiresAt: number;
  payload: OfflinePayload;
};

export function getOfflineIdentityKey(identity: OfflineIdentity): string {
  return JSON.stringify([
    identity.userId,
    identity.organizationId,
    identity.sessionId,
    identity.impersonating,
  ]);
}

export function parseStoredOfflineBundle(
  raw: string | null,
  expectedIdentityKey: string,
  now = Date.now(),
): StoredOfflineBundle | null {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<StoredOfflineBundle>;
    if (
      parsed.identityKey !== expectedIdentityKey ||
      typeof parsed.expiresAt !== "number" ||
      parsed.expiresAt <= now ||
      !parsed.payload ||
      typeof parsed.payload !== "object"
    ) {
      return null;
    }

    return parsed as StoredOfflineBundle;
  } catch {
    return null;
  }
}

export function createStoredOfflineBundle(
  identityKey: string,
  payload: OfflinePayload,
  now = Date.now(),
): StoredOfflineBundle {
  return {
    identityKey,
    expiresAt: now + OFFLINE_BUNDLE_TTL_MS,
    payload,
  };
}

export function clearOfflineStorage(storage: Pick<Storage, "removeItem">): void {
  storage.removeItem(OFFLINE_STORAGE_KEY);
  storage.removeItem(OFFLINE_IDENTITY_KEY);
  storage.removeItem(OFFLINE_LAST_SYNC_KEY);
  for (const key of LEGACY_OFFLINE_KEYS) storage.removeItem(key);
}
