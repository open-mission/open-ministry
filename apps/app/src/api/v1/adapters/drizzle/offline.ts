import "server-only";

import type { OfflineBundlePort } from "@openministry/core";

import { getOfflineBundle } from "@/lib/offline-service";

export function createOfflineBundleAdapter(): OfflineBundlePort {
  return {
    getBundle(organizationId, userId) {
      return getOfflineBundle(organizationId, userId);
    },
  };
}
