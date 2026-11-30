import { beforeEach, describe, expect, it } from "bun:test";
import { createAppDeps, type CalendarFeedResult } from "@openministry/core";
import { createApiApp } from "@openministry/api";

let allowed = true;
let feed: CalendarFeedResult | null = {
  feedId: "feed-1",
  organizationId: "org-1",
  personId: "person-1",
  ics: "BEGIN:VCALENDAR\r\nEND:VCALENDAR",
  fileName: "calendario.ics",
};
let loadCalls = 0;

function setupApp() {
  const deps = createAppDeps({
    rateLimiter: {
      async check() {
        return {
          allowed,
          remaining: allowed ? 59 : 0,
          retryAfterSeconds: allowed ? 0 : 45,
        };
      },
    },
    calendarFeed: {
      async loadByToken() {
        loadCalls++;
        return feed;
      },
    },
  });

  return createApiApp(deps, {
    resolver: { async resolve() { return null; } },
    basePath: "/api/v1",
  });
}

const VALID_TOKEN = "a".repeat(43);

beforeEach(() => {
  allowed = true;
  loadCalls = 0;
  feed = {
    feedId: "feed-1",
    organizationId: "org-1",
    personId: "person-1",
    ics: "BEGIN:VCALENDAR\r\nEND:VCALENDAR",
    fileName: "calendario.ics",
  };
});

describe("GET /api/v1/calendar/feed/[token]", () => {
  it("responde 429 com Retry-After e sem cache antes de consultar o banco", async () => {
    allowed = false;
    const app = setupApp();

    const response = await app.request(`/api/v1/calendar/feed/${VALID_TOKEN}`, {
      headers: { "x-real-ip": "203.0.113.9" },
    });

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("45");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(loadCalls).toBe(0);
  });

  it("rejeita token curto com 404 opaco sem consultar o banco", async () => {
    const app = setupApp();

    const response = await app.request("/api/v1/calendar/feed/token-123");

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(loadCalls).toBe(0);
  });

  it("mantém 404 opaco para token desconhecido quando o limite permite", async () => {
    feed = null;
    const app = setupApp();

    const response = await app.request(`/api/v1/calendar/feed/${VALID_TOKEN}`);

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(loadCalls).toBe(1);
  });
});
