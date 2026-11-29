import { describe, expect, it } from "bun:test";
import { InMemoryRateLimiter } from "./rate-limit";
import { collectAuditEvents } from "./audit";

describe("InMemoryRateLimiter", () => {
  it("allows requests under the limit and reports remaining quota", async () => {
    const limiter = new InMemoryRateLimiter(() => 0);
    expect(await limiter.check("invite:user-1", 2, 60)).toEqual({
      allowed: true,
      remaining: 1,
      retryAfterSeconds: 0,
    });
    expect((await limiter.check("invite:user-1", 2, 60)).remaining).toBe(0);
  });

  it("blocks the third request in the window with a retry hint", async () => {
    let now = 0;
    const limiter = new InMemoryRateLimiter(() => now);
    await limiter.check("key", 2, 60);
    await limiter.check("key", 2, 60);
    now = 1_000;
    const blocked = await limiter.check("key", 2, 60);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("frees the slot once the window expires", async () => {
    let now = 0;
    const limiter = new InMemoryRateLimiter(() => now);
    await limiter.check("key", 1, 10);
    now = 11_000;
    expect((await limiter.check("key", 1, 10)).allowed).toBe(true);
  });
});

describe("collectAuditEvents", () => {
  it("captures events through the AuditPort", async () => {
    const { port, events } = collectAuditEvents();
    await port.record({
      action: "test.action",
      actorUserId: "u1",
      actorEmail: "u1@test",
      targetType: "user",
      targetId: "u1",
      summary: "test",
    });
    expect(events).toHaveLength(1);
    expect(events[0].action).toBe("test.action");
  });
});
