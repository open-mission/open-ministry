import { OFFLINE_IDENTITY_KEY } from "@/lib/offline-cache";

type Connection = { saveData?: boolean; effectiveType?: string };

export function canWarmTeams(online: boolean, visible: boolean, connection?: Connection) {
  return online && visible && !connection?.saveData &&
    !["slow-2g", "2g", "3g"].includes(connection?.effectiveType ?? "");
}

export function scheduleTeamPrefetch(request: () => void) {
  let stopped = false;
  let requested = false;
  const warm = () => {
    const connection = (navigator as Navigator & { connection?: Connection }).connection;
    if (stopped || requested || !canWarmTeams(navigator.onLine, !document.hidden, connection)) return;
    requested = true;
    request();
  };
  const timer = window.setTimeout(warm, 650);
  const stop = () => {
    stopped = true;
    window.clearTimeout(timer);
    window.removeEventListener("online", warm);
    document.removeEventListener("visibilitychange", warm);
    window.removeEventListener("offline-cache-identity-changing", stop);
    window.removeEventListener("storage", onStorage);
  };
  function onStorage(event: StorageEvent) {
    if (event.key === null || event.key === OFFLINE_IDENTITY_KEY) stop();
  }
  window.addEventListener("online", warm);
  document.addEventListener("visibilitychange", warm);
  window.addEventListener("offline-cache-identity-changing", stop);
  window.addEventListener("storage", onStorage);
  return { warm, stop };
}
