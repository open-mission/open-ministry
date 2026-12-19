import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import type { useRouter } from "next/navigation";
import { OFFLINE_IDENTITY_KEY } from "@/lib/offline-cache";

type Connection = { saveData?: boolean; effectiveType?: string };

export function canWarmTeams(online: boolean, visible: boolean, connection?: Connection) {
  return online && visible && !connection?.saveData &&
    !["slow-2g", "2g", "3g"].includes(connection?.effectiveType ?? "");
}

// Let the current panel start rendering before requesting a single sibling.
// Next's router owns the payload, expiration and refresh invalidation.
export function scheduleTeamPrefetch(
  router: Pick<ReturnType<typeof useRouter>, "prefetch">,
  href: string,
) {
  let stopped = false;
  let requested = false;
  const warm = () => {
    const connection = (navigator as Navigator & { connection?: Connection }).connection;
    if (stopped || requested || !canWarmTeams(navigator.onLine, !document.hidden, connection)) return;
    requested = true;
    // AUTO can stop at the loading boundary for this dynamic route.
    router.prefetch(href, {
      kind: PrefetchKind.FULL,
      onInvalidate: () => { requested = false; },
    });
  };
  const timer = window.setTimeout(warm, 650);
  const stop = () => {
    stopped = true;
    window.clearTimeout(timer);
    window.removeEventListener("offline-cache-identity-changing", stop);
    window.removeEventListener("storage", onStorage);
  };
  function onStorage(event: StorageEvent) {
    if (event.key === null || event.key === OFFLINE_IDENTITY_KEY) stop();
  }
  window.addEventListener("offline-cache-identity-changing", stop);
  window.addEventListener("storage", onStorage);
  return { warm, stop };
}
