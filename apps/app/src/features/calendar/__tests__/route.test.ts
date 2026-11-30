import { beforeEach, describe, expect, it } from "bun:test";
import { createAppDeps, type CalendarFeedResult } from "@openministry/core";
import { createApiApp } from "@openministry/api";

let mockFeed: CalendarFeedResult | null = null;
let mockError: Error | null = null;

const validIcs = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "PRODID:-//OpenMinistry//Agenda//PT-BR",
  "BEGIN:VEVENT",
  "UID:event-1@openministry",
  "SUMMARY:Escala: Culto",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

function setupApp() {
  const deps = createAppDeps({
    calendarFeed: {
      async loadByToken() {
        if (mockError) throw mockError;
        return mockFeed;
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
  mockError = null;
  mockFeed = {
    feedId: "feed-1",
    organizationId: "org-1",
    personId: "person-1",
    ics: validIcs,
    fileName: "openministry.ics",
  };
});

describe("GET /api/v1/calendar/feed/[token]", () => {
  it("devolve o ICS com ETag e sem liberar cache público", async () => {
    const app = setupApp();
    const response = await app.request(`/api/v1/calendar/feed/${VALID_TOKEN}`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/calendar; charset=utf-8",
    );
    expect(response.headers.get("content-disposition")).toContain(
      "openministry.ics",
    );
    expect(response.headers.get("cache-control")).toContain("private");
    expect(response.headers.get("etag")).toMatch(/^"[a-f0-9]{64}"$/);
    expect(response.headers.get("x-robots-tag")).toContain("noindex");
    expect(await response.text()).toBe(validIcs);
  });

  it("responde 304 quando o cliente repete o ETag atual", async () => {
    const app = setupApp();
    const first = await app.request(`/api/v1/calendar/feed/${VALID_TOKEN}`);
    const etag = first.headers.get("etag") ?? "";

    const second = await app.request(`/api/v1/calendar/feed/${VALID_TOKEN}`, {
      headers: { "if-none-match": etag },
    });

    expect(second.status).toBe(304);
    expect(await second.text()).toBe("");
  });

  it("responde 404 para token desconhecido ou revogado", async () => {
    const app = setupApp();
    mockFeed = null;

    const response = await app.request(`/api/v1/calendar/feed/${VALID_TOKEN}`);

    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("text/plain");
    expect(await response.text()).toContain("não encontrado");
  });

  it("responde 500 sem vazar detalhes do erro", async () => {
    const app = setupApp();
    mockError = new Error("DATABASE_URL leaked here");

    const response = await app.request(`/api/v1/calendar/feed/${VALID_TOKEN}`);

    expect(response.status).toBe(500);
    const body = await response.text();
    expect(body).not.toContain("DATABASE_URL");
  });
});
