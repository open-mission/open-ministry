export function createNotificationCountPoller(
  loadCount: () => Promise<void>,
  minimumIntervalMs = 30_000,
) {
  let lastStartedAt = Number.NEGATIVE_INFINITY;
  let inFlight: Promise<void> | null = null;

  return function pollCount() {
    if (inFlight) return inFlight;

    const now = Date.now();
    if (now - lastStartedAt < minimumIntervalMs) return Promise.resolve();

    lastStartedAt = now;
    inFlight = loadCount().finally(() => {
      inFlight = null;
    });
    return inFlight;
  };
}
