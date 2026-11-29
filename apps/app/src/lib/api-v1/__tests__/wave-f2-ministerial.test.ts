import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { LEGACY_ROUTE_REDIRECTS } from "@/components/app/route-consolidation";
import { BirthdaysTabPanel } from "@/components/birthdays/birthdays-tab-panel";
import { ApiV1Error } from "@/lib/api-v1/client";
import {
  addDepartmentMemberV1,
  createDepartmentV1,
  createPersonV1,
  createUnavailabilityV1,
  deleteDepartmentV1,
  deletePersonV1,
  deleteUnavailabilityV1,
  getMoodOverviewV1,
  getPersonMoodHistoryV1,
  getPersonV1,
  getTeamAvailabilityV1,
  getWeeklyAvailabilityV1,
  linkPersonV1,
  listDepartmentsV1,
  listPeopleV1,
  listUnavailabilitiesV1,
  removeDepartmentMemberV1,
  saveWeeklyAvailabilityV1,
  submitMoodCheckinV1,
  toggleDepartmentLeaderV1,
  toggleDepartmentModuleV1,
  updateDepartmentV1,
  updateMemberExperienceV1,
  updatePersonV1,
} from "@/lib/api-v1/ministerial-endpoints";

type Call = {
  url: string;
  method?: string;
  body?: unknown;
  credentials?: RequestCredentials;
};

function recorder(payload: unknown = { ok: true }) {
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
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as unknown as typeof fetch;

  return { fetchImpl, calls };
}

describe("Onda F2 — People endpoints", () => {
  it("lists people with every supported query param and credentials: include", async () => {
    const { fetchImpl, calls } = recorder([]);

    await listPeopleV1(
      {
        search: "ana",
        departmentId: "dep-1",
        hasAccount: "linked",
        birthdayMonth: 5,
        page: 2,
        limit: 25,
      },
      { fetchImpl },
    );

    expect(calls[0].url).toBe(
      "/api/v1/people?search=ana&departmentId=dep-1&hasAccount=linked&birthdayMonth=5&page=2&limit=25",
    );
    expect(calls[0].method).toBe("GET");
    expect(calls[0].credentials).toBe("include");
  });

  it("omits empty list params", async () => {
    const { fetchImpl, calls } = recorder([]);
    await listPeopleV1({ search: "" }, { fetchImpl });
    expect(calls[0].url).toBe("/api/v1/people");
  });

  it("creates, reads, updates and deletes a person", async () => {
    const { fetchImpl, calls } = recorder({});

    await createPersonV1(
      { name: "Ana Souza", birthday: "1990-11-20" },
      { fetchImpl },
    );
    await getPersonV1("person-1", { fetchImpl });
    await updatePersonV1("person-1", { phone: "11999990000" }, { fetchImpl });
    await deletePersonV1("person-1", { force: true, fetchImpl });
    await deletePersonV1("person-2", { fetchImpl });

    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      "POST /api/v1/people",
      "GET /api/v1/people/person-1",
      "PATCH /api/v1/people/person-1",
      "DELETE /api/v1/people/person-1?force=true",
      "DELETE /api/v1/people/person-2",
    ]);
    expect(calls[0].body).toEqual({
      name: "Ana Souza",
      birthday: "1990-11-20",
    });
    expect(calls[2].body).toEqual({ phone: "11999990000" });
  });

  it("links and unlinks a person to an account", async () => {
    const { fetchImpl, calls } = recorder({});

    await linkPersonV1("person-1", {
      userId: "user-9",
      force: true,
      fetchImpl,
    });
    await linkPersonV1("person-1", { userId: null, fetchImpl });

    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      "POST /api/v1/people/person-1/link",
      "POST /api/v1/people/person-1/link",
    ]);
    expect(calls[0].body).toEqual({ userId: "user-9", force: true });
    expect(calls[1].body).toEqual({ userId: null, force: false });
  });

  it("reads the Felicitômetro overview, history and submits a check-in", async () => {
    const { fetchImpl, calls } = recorder({});

    await getMoodOverviewV1({ fetchImpl });
    await getPersonMoodHistoryV1("person-1", { fetchImpl });
    await submitMoodCheckinV1(
      { score: 3, needsPrayer: true, needsTalk: false, notes: "Oração" },
      { fetchImpl },
    );

    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      "GET /api/v1/people/mood/overview",
      "GET /api/v1/people/person-1/mood",
      "POST /api/v1/people/mood",
    ]);
    expect(calls[2].body).toEqual({
      score: 3,
      needsPrayer: true,
      needsTalk: false,
      notes: "Oração",
    });
  });
});

describe("Onda F2 — Department endpoints", () => {
  it("covers list, create, update and delete", async () => {
    const { fetchImpl, calls } = recorder({});

    await listDepartmentsV1({ fetchImpl });
    await createDepartmentV1(
      { name: "Louvor", description: "Equipe de música" },
      { fetchImpl },
    );
    await updateDepartmentV1(
      "dep-1",
      { name: "Louvor e Adoração" },
      { fetchImpl },
    );
    await deleteDepartmentV1("dep-1", { fetchImpl });

    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      "GET /api/v1/departments",
      "POST /api/v1/departments",
      "PATCH /api/v1/departments/dep-1",
      "DELETE /api/v1/departments/dep-1",
    ]);
    expect(calls[1].body).toEqual({
      name: "Louvor",
      description: "Equipe de música",
    });
  });

  it("manages members, leaders, modules and experience levels", async () => {
    const { fetchImpl, calls } = recorder({});

    await addDepartmentMemberV1("dep-1", {
      personId: "person-1",
      isLeader: true,
      fetchImpl,
    });
    await removeDepartmentMemberV1("dep-1", "person-1", { fetchImpl });
    await toggleDepartmentLeaderV1("dep-1", {
      personId: "person-1",
      isLeader: false,
      fetchImpl,
    });
    await toggleDepartmentModuleV1("dep-1", "rehearsals", {
      enabled: true,
      fetchImpl,
    });
    await updateMemberExperienceV1("dep-1", "person-1", {
      functionId: "fn-1",
      level: "advanced",
      fetchImpl,
    });

    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      "POST /api/v1/departments/dep-1/members",
      "DELETE /api/v1/departments/dep-1/members/person-1",
      "PATCH /api/v1/departments/dep-1/leader",
      "PATCH /api/v1/departments/dep-1/modules/rehearsals",
      "PATCH /api/v1/departments/dep-1/members/person-1/experience",
    ]);
    expect(calls[0].body).toEqual({ personId: "person-1", isLeader: true });
    expect(calls[2].body).toEqual({ personId: "person-1", isLeader: false });
    expect(calls[3].body).toEqual({ enabled: true });
    expect(calls[4].body).toEqual({
      functionId: "fn-1",
      level: "advanced",
    });
  });
});

describe("Onda F2 — Availability endpoints", () => {
  it("reads and saves the weekly grid", async () => {
    const { fetchImpl, calls } = recorder({});

    await getWeeklyAvailabilityV1({ fetchImpl });
    await saveWeeklyAvailabilityV1(
      {
        days: [{ dayOfWeek: 0, periods: ["morning", "evening"] }],
        generalNotes: "Prefiro domingos",
      },
      { fetchImpl },
    );

    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      "GET /api/v1/availability/weekly",
      "PUT /api/v1/availability/weekly",
    ]);
    expect(calls[1].body).toEqual({
      days: [{ dayOfWeek: 0, periods: ["morning", "evening"] }],
      generalNotes: "Prefiro domingos",
    });
  });

  it("lists, creates and deletes unavailabilities", async () => {
    const { fetchImpl, calls } = recorder({});

    await listUnavailabilitiesV1({ fetchImpl });
    await createUnavailabilityV1(
      {
        date: "2026-12-25",
        reason: "Natal",
        allDay: false,
        periods: ["morning"],
      },
      { fetchImpl },
    );
    await deleteUnavailabilityV1("unavail-1", { fetchImpl });

    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      "GET /api/v1/availability/unavailability",
      "POST /api/v1/availability/unavailability",
      "DELETE /api/v1/availability/unavailability/unavail-1",
    ]);
    expect(calls[1].body).toEqual({
      date: "2026-12-25",
      reason: "Natal",
      allDay: false,
      periods: ["morning"],
    });
  });

  it("queries team availability with from, to and optional departmentId", async () => {
    const { fetchImpl, calls } = recorder([]);

    await getTeamAvailabilityV1(
      { from: "2026-11-01", to: "2026-11-30", departmentId: "dep-1" },
      { fetchImpl },
    );
    await getTeamAvailabilityV1(
      { from: "2026-11-01", to: "2026-11-30" },
      { fetchImpl },
    );

    expect(calls[0].url).toBe(
      "/api/v1/availability/team?from=2026-11-01&to=2026-11-30&departmentId=dep-1",
    );
    expect(calls[1].url).toBe(
      "/api/v1/availability/team?from=2026-11-01&to=2026-11-30",
    );
  });

  it("surfaces ApiV1Error with code, status and request id", async () => {
    const fetchImpl = (async () =>
      new Response(
        JSON.stringify({
          error: {
            code: "FORBIDDEN",
            message: "Sem permissão",
            requestId: "req-2",
          },
        }),
        { status: 403 },
      )) as unknown as typeof fetch;

    await expect(
      listDepartmentsV1({ fetchImpl }),
    ).rejects.toMatchObject({
      name: "ApiV1Error",
      code: "FORBIDDEN",
      status: 403,
      requestId: "req-2",
    });

    expect(
      new ApiV1Error({ code: "FORBIDDEN", message: "x", status: 403 }),
    ).toBeInstanceOf(Error);
  });
});

const birthdayPerson = {
  id: "person-1",
  name: "Maria Silva",
  email: null,
  image: null,
  phone: null,
  birthday: "1990-11-20",
  userId: null,
};

const today = { year: 2026, month: 11, day: 19 };

function renderBirthdays(includeAge: boolean, people = [birthdayPerson]) {
  return renderToStaticMarkup(
    createElement(BirthdaysTabPanel, {
      people,
      includeAge,
      ownBirthday: null,
      today,
    }),
  );
}

describe("Onda F2 — BirthdaysTabPanel privacy", () => {
  it("hides birth year and age when includeAge is false", () => {
    const markup = renderBirthdays(false);

    expect(markup).toContain("Maria Silva");
    expect(markup).not.toContain("1990");
    expect(markup).not.toContain("36 anos");
    expect(markup).not.toContain("completa 36");
  });

  it("shows birth year and age when includeAge is true", () => {
    const markup = renderBirthdays(true);

    expect(markup).toContain("1990");
    expect(markup).toContain("36 anos");
  });

  it("renders the shared StandardEmptyState when nobody has a birthday", () => {
    const markup = renderBirthdays(true, []);

    expect(markup).toContain('data-slot="standard-empty-state"');
    expect(markup).toContain("Nenhuma data cadastrada ainda");
    expect(markup).not.toContain("Pessoas com data");
  });
});

describe("Onda F2 — canonical redirects", () => {
  it("redirects /birthdays to /members?tab=birthdays", async () => {
    const source = await Bun.file(
      new URL("../../../app/(app)/birthdays/page.tsx", import.meta.url),
    ).text();

    expect(LEGACY_ROUTE_REDIRECTS["/birthdays"]).toBe(
      "/members?tab=birthdays",
    );
    expect(source).toContain("LEGACY_ROUTE_REDIRECTS");
    expect(source).toContain('redirect(LEGACY_ROUTE_REDIRECTS["/birthdays"])');
    expect(source).toContain('title: "Aniversariantes"');
  });
});
