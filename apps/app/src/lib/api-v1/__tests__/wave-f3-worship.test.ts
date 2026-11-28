import { describe, expect, it } from "bun:test";

import { ApiV1Error } from "@/lib/api-v1/client";
import {
  answerScheduleSubstitutionV1,
  applyPlanTemplateV1,
  assignSchedulePersonV1,
  createEventV1,
  createPlanItemV1,
  createRehearsalV1,
  deleteEventV1,
  deletePlanItemV1,
  deletePlanTemplateV1,
  deleteRehearsalV1,
  exportPlanV1,
  getEventV1,
  getPlanV1,
  getPublicPlanV1,
  getScheduleMonthV1,
  importPlanV1,
  listCalendarEventsV1,
  listEventsV1,
  listPlanTemplatesV1,
  listRehearsalAttendanceV1,
  listRehearsalsV1,
  listScheduleV1,
  markRehearsalAttendanceV1,
  removeScheduleAssignmentV1,
  reorderPlanItemsV1,
  requestPlanPdfV1,
  requestScheduleSubstitutionV1,
  respondScheduleAssignmentV1,
  savePlanTemplateV1,
  togglePlanShareV1,
  updateEventV1,
  updatePlanItemV1,
} from "@/lib/api-v1/worship-endpoints";

type Call = {
  url: string;
  method?: string;
  body?: unknown;
  credentials?: RequestCredentials;
};

function recorder(payload: unknown = { ok: true }, status = 200) {
  const calls: Call[] = [];

  const fetchImpl = (async (url: string, init?: RequestInit) => {
    calls.push({
      url,
      method: init?.method,
      body:
        typeof init?.body === "string" ? JSON.parse(init.body) : init?.body,
      credentials: init?.credentials,
    });

    return new Response(JSON.stringify({ data: payload }), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }) as unknown as typeof fetch;

  return { fetchImpl, calls };
}

const scopeCalls = (calls: Call[]) =>
  calls.map((call) => `${call.method} ${call.url}`);

describe("Onda F3 — Events endpoints", () => {
  it("lists events and the calendar feed with every query param", async () => {
    const { fetchImpl, calls } = recorder([]);

    await listEventsV1(
      {
        from: "2026-11-01",
        to: "2026-11-30",
        kind: "service",
        departmentId: "dep-1",
        page: 2,
        limit: 50,
      },
      { fetchImpl },
    );
    await listCalendarEventsV1(
      { from: "2026-11-01", to: "2026-11-30" },
      { fetchImpl },
    );

    expect(calls[0].url).toBe(
      "/api/v1/events?from=2026-11-01&to=2026-11-30&kind=service&departmentId=dep-1&page=2&limit=50",
    );
    expect(calls[1].url).toBe(
      "/api/v1/calendar/events?from=2026-11-01&to=2026-11-30",
    );
    expect(calls[0].method).toBe("GET");
    expect(calls[0].credentials).toBe("include");
  });

  it("omits empty list params", async () => {
    const { fetchImpl, calls } = recorder([]);
    await listEventsV1({ from: "", kind: undefined }, { fetchImpl });
    expect(calls[0].url).toBe("/api/v1/events");
  });

  it("creates, reads, updates and deletes with single/series scope", async () => {
    const { fetchImpl, calls } = recorder({});

    const input = {
      title: "Culto de domingo",
      startsAt: "2026-11-01T18:00:00.000Z",
      endsAt: "2026-11-01T20:00:00.000Z",
      kind: "service" as const,
      departmentIds: ["dep-1"],
    };

    await createEventV1(input, { fetchImpl });
    await getEventV1("event-1", { fetchImpl });
    await updateEventV1("event-1", { title: "Novo" }, { fetchImpl });
    await updateEventV1(
      "event-1",
      { title: "Novo" },
      { scope: "series", fetchImpl },
    );
    await deleteEventV1("event-1", "single", { fetchImpl });
    await deleteEventV1("event-1", "series", { fetchImpl });

    expect(scopeCalls(calls)).toEqual([
      "POST /api/v1/events",
      "GET /api/v1/events/event-1",
      "PATCH /api/v1/events/event-1",
      "PATCH /api/v1/events/event-1?scope=series",
      "DELETE /api/v1/events/event-1?scope=single",
      "DELETE /api/v1/events/event-1?scope=series",
    ]);
    expect(calls[0].body).toEqual(input);
    expect(calls[2].body).toEqual({ title: "Novo" });
  });

  it("encodes ids in the path", async () => {
    const { fetchImpl, calls } = recorder({});
    await getEventV1("a/b", { fetchImpl });
    expect(calls[0].url).toBe("/api/v1/events/a%2Fb");
  });
});

describe("Onda F3 — Schedule endpoints", () => {
  it("reads the event schedule and the monthly grid", async () => {
    const { fetchImpl, calls } = recorder({});

    await listScheduleV1("event-1", { fetchImpl });
    await getScheduleMonthV1(
      { from: "2026-11-01", to: "2026-11-30" },
      { fetchImpl },
    );

    expect(scopeCalls(calls)).toEqual([
      "GET /api/v1/schedules?eventId=event-1",
      "GET /api/v1/schedules/month?from=2026-11-01&to=2026-11-30",
    ]);
  });

  it("assigns and removes people", async () => {
    const { fetchImpl, calls } = recorder({});

    await assignSchedulePersonV1(
      {
        eventId: "event-1",
        departmentId: "dep-1",
        functionId: "fn-1",
        personId: "person-1",
      },
      { fetchImpl },
    );
    await removeScheduleAssignmentV1("assignment-1", { fetchImpl });

    expect(scopeCalls(calls)).toEqual([
      "POST /api/v1/schedules/assignments",
      "DELETE /api/v1/schedules/assignments/assignment-1",
    ]);
    expect(calls[0].body).toEqual({
      eventId: "event-1",
      departmentId: "dep-1",
      functionId: "fn-1",
      personId: "person-1",
    });
  });

  it("confirms, declines, requests and answers substitutions", async () => {
    const { fetchImpl, calls } = recorder({});

    await respondScheduleAssignmentV1(
      "assignment-1",
      { status: "confirmed" },
      { fetchImpl },
    );
    await respondScheduleAssignmentV1(
      "assignment-1",
      { status: "declined", note: "Viagem" },
      { fetchImpl },
    );
    await requestScheduleSubstitutionV1("assignment-1", {}, { fetchImpl });
    await requestScheduleSubstitutionV1(
      "assignment-1",
      { candidatePersonId: "person-2" },
      { fetchImpl },
    );
    await answerScheduleSubstitutionV1(
      "request-1",
      { status: "accepted" },
      { fetchImpl },
    );

    expect(scopeCalls(calls)).toEqual([
      "POST /api/v1/schedules/assignments/assignment-1/response",
      "POST /api/v1/schedules/assignments/assignment-1/response",
      "POST /api/v1/schedules/assignments/assignment-1/substitution",
      "POST /api/v1/schedules/assignments/assignment-1/substitution",
      "PATCH /api/v1/schedules/substitutions/request-1",
    ]);
    expect(calls[1].body).toEqual({ status: "declined", note: "Viagem" });
    expect(calls[2].body).toEqual({});
    expect(calls[3].body).toEqual({ candidatePersonId: "person-2" });
    expect(calls[4].body).toEqual({ status: "accepted" });
  });
});

describe("Onda F3 — Plan endpoints", () => {
  it("reads a plan and manages items", async () => {
    const { fetchImpl, calls } = recorder({});

    await getPlanV1("event-1", { fetchImpl });
    await createPlanItemV1(
      "event-1",
      { type: "item", title: "Abertura", durationSeconds: 300 },
      { fetchImpl },
    );
    await updatePlanItemV1(
      "item-1",
      { title: "Oração", durationSeconds: 120 },
      { fetchImpl },
    );
    await deletePlanItemV1("item-1", { fetchImpl });
    await reorderPlanItemsV1("event-1", ["item-2", "item-1"], { fetchImpl });

    expect(scopeCalls(calls)).toEqual([
      "GET /api/v1/plans/event-1",
      "POST /api/v1/plans/event-1/items",
      "PATCH /api/v1/plans/items/item-1",
      "DELETE /api/v1/plans/items/item-1",
      "PUT /api/v1/plans/event-1/order",
    ]);
    expect(calls[1].body).toEqual({
      type: "item",
      title: "Abertura",
      durationSeconds: 300,
    });
    expect(calls[2].body).toEqual({
      title: "Oração",
      durationSeconds: 120,
    });
    expect(calls[4].body).toEqual({ orderedIds: ["item-2", "item-1"] });
  });

  it("lists, saves, applies and deletes templates", async () => {
    const { fetchImpl, calls } = recorder({});

    await listPlanTemplatesV1({ fetchImpl });
    await savePlanTemplateV1("event-1", "Culto padrão", { fetchImpl });
    await applyPlanTemplateV1("event-1", "template-1", { fetchImpl });
    await deletePlanTemplateV1("template-1", { fetchImpl });

    expect(scopeCalls(calls)).toEqual([
      "GET /api/v1/plans/templates",
      "POST /api/v1/plans/event-1/template",
      "POST /api/v1/plans/event-1/template/template-1/apply",
      "DELETE /api/v1/plans/templates/template-1",
    ]);
    expect(calls[1].body).toEqual({ name: "Culto padrão" });
  });

  it("exports, imports, shares and requests the PDF", async () => {
    const { fetchImpl, calls } = recorder({});

    await exportPlanV1("event-1", { fetchImpl });
    await importPlanV1(
      "event-1",
      {
        title: "Importado",
        items: [{ type: "item", title: "Leitura", durationSeconds: 60 }],
      },
      { fetchImpl },
    );
    await togglePlanShareV1(
      "event-1",
      { enabled: true, allowPdf: false, regenerate: true },
      { fetchImpl },
    );
    await requestPlanPdfV1("event-1", { fetchImpl });

    expect(scopeCalls(calls)).toEqual([
      "GET /api/v1/plans/event-1/export",
      "POST /api/v1/plans/event-1/import",
      "POST /api/v1/plans/event-1/share",
      "POST /api/v1/plans/event-1/pdf",
    ]);
    expect(calls[2].body).toEqual({
      enabled: true,
      allowPdf: false,
      regenerate: true,
    });
  });

  it("fetches a public plan without an authenticated envelope", async () => {
    const { fetchImpl, calls } = recorder({
      organizationName: "Igreja",
      event: {
        title: "Culto",
        description: "Descrição pública",
        location: "Templo",
        startsAt: "2026-11-01T18:00:00.000Z",
        endsAt: "2026-11-01T20:00:00.000Z",
        allowPdf: true,
      },
      items: [
        {
          title: "Abertura",
          description: "Nota interna que não deve aparecer",
          type: "item",
          durationSeconds: 300,
          startTime: "18:00",
          responsible: "Ana",
          songTitle: null,
          songKey: null,
        },
      ],
    });

    const { data } = await getPublicPlanV1("token-1234567890abcd", {
      fetchImpl,
    });

    expect(calls[0].url).toBe(
      "/api/v1/share/plans/token-1234567890abcd",
    );
    expect(calls[0].method).toBe("GET");
    // The public payload exposes an internal `description`; the share page must
    // never render it (asserted separately on the page source).
    expect(data.items[0].description).toBe(
      "Nota interna que não deve aparecer",
    );
  });
});

describe("Onda F3 — Rehearsal endpoints", () => {
  it("lists, creates and deletes rehearsals", async () => {
    const { fetchImpl, calls } = recorder({});

    await listRehearsalsV1("dep-1", { fetchImpl });
    await createRehearsalV1(
      {
        departmentId: "dep-1",
        title: "Ensaio de quinta",
        startsAt: "2026-11-05T23:00:00.000Z",
        endsAt: "2026-11-06T01:00:00.000Z",
        songIds: ["song-1"],
      },
      { fetchImpl },
    );
    await deleteRehearsalV1("event-1", { fetchImpl });

    expect(scopeCalls(calls)).toEqual([
      "GET /api/v1/rehearsals?departmentId=dep-1",
      "POST /api/v1/rehearsals",
      "DELETE /api/v1/rehearsals/event-1",
    ]);
    expect(calls[1].body).toEqual({
      departmentId: "dep-1",
      title: "Ensaio de quinta",
      startsAt: "2026-11-05T23:00:00.000Z",
      endsAt: "2026-11-06T01:00:00.000Z",
      songIds: ["song-1"],
    });
  });

  it("lists and marks attendance", async () => {
    const { fetchImpl, calls } = recorder({});

    await listRehearsalAttendanceV1("event-1", { fetchImpl });
    await markRehearsalAttendanceV1(
      "event-1",
      { personId: "person-1", status: "present" },
      { fetchImpl },
    );

    expect(scopeCalls(calls)).toEqual([
      "GET /api/v1/rehearsals/event-1/attendance",
      "POST /api/v1/rehearsals/event-1/attendance",
    ]);
    expect(calls[1].body).toEqual({
      personId: "person-1",
      status: "present",
    });
  });
});

describe("Onda F3 — error surface", () => {
  it("surfaces ApiV1Error with code, status and request id", async () => {
    const fetchImpl = (async () =>
      new Response(
        JSON.stringify({
          error: {
            code: "CONFLICT",
            message: "Horário indisponível",
            requestId: "req-f3",
          },
        }),
        { status: 409 },
      )) as unknown as typeof fetch;

    await expect(
      assignSchedulePersonV1(
        {
          eventId: "event-1",
          departmentId: "dep-1",
          functionId: "fn-1",
          personId: "person-1",
        },
        { fetchImpl },
      ),
    ).rejects.toMatchObject({
      name: "ApiV1Error",
      code: "CONFLICT",
      status: 409,
      requestId: "req-f3",
    });

    expect(
      new ApiV1Error({ code: "EXPIRED", message: "x", status: 410 }),
    ).toBeInstanceOf(Error);
  });
});
