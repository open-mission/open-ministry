import { describe, expect, it } from "bun:test";

import {
  canStartOfflineSync,
  createStoredOfflineBundle,
  clearOfflineStorage,
  getOfflineSyncGeneration,
  getOfflineIdentityKey,
  invalidateOfflineSyncs,
  isOfflineSyncResponseCurrent,
  OFFLINE_BUNDLE_TTL_MS,
  OFFLINE_IDENTITY_KEY,
  OFFLINE_LAST_SYNC_KEY,
  OFFLINE_STORAGE_KEY,
  LEGACY_OFFLINE_KEYS,
  parseStoredOfflineBundle,
  readOfflineStorageItem,
  type OfflineIdentity,
} from "@/lib/offline-cache";
import type { OfflinePayload } from "@/lib/offline-types";

const identity: OfflineIdentity = {
  userId: "user-1",
  organizationId: "org-1",
  sessionId: "session-1",
  impersonating: false,
};

const payload = {
  syncedAt: "2026-12-19T12:00:00.000Z",
  user: {
    id: "user-1",
    name: "Membro",
    email: "membro@example.com",
    role: "member",
    organizationId: "org-1",
    organizationName: "Igreja",
  },
  roleLevel: "member",
  myAssignments: [],
  upcomingEvents: [],
  ordersOfService: [],
  fullSchedules: [],
  emergencyContacts: [],
} satisfies OfflinePayload;

describe("offline cache identity and expiry", () => {
  it("partitions cached bundles by user, organization, session, and impersonation", () => {
    const identityKey = getOfflineIdentityKey(identity);
    const stored = createStoredOfflineBundle(identityKey, payload, 1000);

    expect(
      parseStoredOfflineBundle(JSON.stringify(stored), identityKey, 1001)?.payload,
    ).toEqual(payload);
    expect(
      parseStoredOfflineBundle(
        JSON.stringify(stored),
        getOfflineIdentityKey({ ...identity, organizationId: "org-2" }),
        1001,
      ),
    ).toBeNull();
    expect(
      getOfflineIdentityKey({ ...identity, userId: "user-2" }),
    ).not.toBe(identityKey);
    expect(
      getOfflineIdentityKey({ ...identity, sessionId: "session-2" }),
    ).not.toBe(identityKey);
    expect(
      getOfflineIdentityKey({ ...identity, impersonating: true }),
    ).not.toBe(identityKey);
  });

  it("expires bundles after the configured retention period", () => {
    const identityKey = getOfflineIdentityKey(identity);
    const stored = createStoredOfflineBundle(identityKey, payload, 1000);

    expect(stored.expiresAt).toBe(1000 + OFFLINE_BUNDLE_TTL_MS);
    expect(
      parseStoredOfflineBundle(
        JSON.stringify(stored),
        identityKey,
        stored.expiresAt,
      ),
    ).toBeNull();
  });

  it("rejects malformed cached data", () => {
    expect(parseStoredOfflineBundle("not json", "identity")).toBeNull();
    expect(parseStoredOfflineBundle(null, "identity")).toBeNull();
  });

  it("clears current and legacy offline storage keys", () => {
    const values = new Map<string, string>([
      [OFFLINE_STORAGE_KEY, "bundle"],
      [OFFLINE_IDENTITY_KEY, "identity"],
      [OFFLINE_LAST_SYNC_KEY, "timestamp"],
      ...LEGACY_OFFLINE_KEYS.map((key) => [key, "legacy"] as const),
    ]);
    const storage = {
      removeItem: (key: string) => values.delete(key),
    };

    clearOfflineStorage(storage);

    expect(values.size).toBe(0);
  });
});

describe("offline sync lifecycle", () => {
  it("starts a reconnect sync only after the browser is online", () => {
    expect(canStartOfflineSync({
      isBrowser: true,
      isOnline: false,
      isIdentityBlocked: false,
    })).toBe(false);
    expect(canStartOfflineSync({
      isBrowser: true,
      isOnline: true,
      isIdentityBlocked: false,
    })).toBe(true);
  });

  it("rejects a response invalidated by an identity change in another tab", () => {
    const identityKey = getOfflineIdentityKey(identity);
    const requestGeneration = getOfflineSyncGeneration();

    // A storage event from another tab invalidates all requests in this tab.
    invalidateOfflineSyncs();

    expect(isOfflineSyncResponseCurrent({
      requestGeneration,
      currentGeneration: getOfflineSyncGeneration(),
      requestIdentityKey: identityKey,
      currentIdentityKey: identityKey,
      storedIdentityKey: getOfflineIdentityKey({ ...identity, userId: "user-2" }),
      payloadUserId: identity.userId,
      expectedUserId: identity.userId,
      payloadOrganizationId: identity.organizationId,
      expectedOrganizationId: identity.organizationId,
    })).toBe(false);
  });

  it("rejects stale in-flight responses even when the identity marker has not changed", () => {
    const identityKey = getOfflineIdentityKey(identity);
    const requestGeneration = getOfflineSyncGeneration();

    invalidateOfflineSyncs();

    expect(isOfflineSyncResponseCurrent({
      requestGeneration,
      currentGeneration: getOfflineSyncGeneration(),
      requestIdentityKey: identityKey,
      currentIdentityKey: identityKey,
      storedIdentityKey: identityKey,
      payloadUserId: identity.userId,
      expectedUserId: identity.userId,
      payloadOrganizationId: identity.organizationId,
      expectedOrganizationId: identity.organizationId,
    })).toBe(false);
  });

  it("treats disabled storage as unavailable without throwing", () => {
    const disabledStorage = {
      getItem: () => {
        throw new Error("Storage disabled");
      },
    };

    expect(readOfflineStorageItem(disabledStorage, OFFLINE_IDENTITY_KEY)).toBeNull();
  });
});
