import { describe, expect, it } from "bun:test";
import { canWarmTeams, scheduleTeamPrefetch } from "../components/event-team-prefetch";
import { OFFLINE_IDENTITY_KEY } from "@/lib/offline-cache";

describe("event team prefetch", () => {
  it("avoids hidden, offline and constrained connections", () => {
    expect(canWarmTeams(true, true)).toBe(true);
    expect(canWarmTeams(true, true, { effectiveType: "4g" })).toBe(true);
    expect(canWarmTeams(false, true)).toBe(false);
    expect(canWarmTeams(true, false)).toBe(false);
    expect(canWarmTeams(true, true, { saveData: true })).toBe(false);
    for (const effectiveType of ["slow-2g", "2g", "3g"]) {
      expect(canWarmTeams(true, true, { effectiveType })).toBe(false);
    }
  });

  it("shares one request across focus, hover and delay, and stops on identity change", () => {
    const target = new EventTarget();
    let tick = () => {};
    const globals = {
      window: Object.assign(target, {
        setTimeout: (fn: () => void) => { tick = fn; return 1; },
        clearTimeout: () => {},
      }),
      document: { hidden: false },
      navigator: { onLine: true },
    };
    const original = Object.getOwnPropertyDescriptors(globalThis);
    try {
      for (const [key, value] of Object.entries(globals)) {
        Object.defineProperty(globalThis, key, { configurable: true, value });
      }
      const requests: string[] = [];
      let invalidate: (() => void) | undefined;
      const href = "/events/one?tab=teams";
      const task = scheduleTeamPrefetch({
        prefetch(url, options) {
          requests.push(url);
          expect(String(options?.kind)).toBe("full");
          invalidate = options?.onInvalidate;
        },
      }, href);
      task.warm();
      tick();
      task.warm();
      expect(requests).toEqual([href]);
      invalidate?.();
      task.warm();
      expect(requests).toEqual([href, href]);
      invalidate?.();
      target.dispatchEvent(Object.assign(new Event("storage"), { key: OFFLINE_IDENTITY_KEY }));
      task.warm();
      tick();
      expect(requests).toHaveLength(2);
      task.stop();
    } finally {
      for (const key of Object.keys(globals)) {
        const previous = Reflect.get(original, key);
        if (previous) Object.defineProperty(globalThis, key, previous);
        else Reflect.deleteProperty(globalThis, key);
      }
    }
  });
});
