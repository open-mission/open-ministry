import { describe, expect, it, mock } from "bun:test";

import { createNotificationCountPoller } from "@/lib/notification-count-polling";

describe("createNotificationCountPoller", () => {
  it("coalesces overlapping calls and throttles focus events", async () => {
    let resolveRequest!: () => void;
    const loadCount = mock(
      () =>
        new Promise<void>((resolve) => {
          resolveRequest = () => resolve();
        }),
    );
    const pollCount = createNotificationCountPoller(loadCount, 30_000);

    const firstPoll = pollCount();
    const overlappingPoll = pollCount();
    expect(loadCount).toHaveBeenCalledTimes(1);

    resolveRequest();
    await Promise.all([firstPoll, overlappingPoll]);
    await pollCount();

    expect(loadCount).toHaveBeenCalledTimes(1);
  });
});
