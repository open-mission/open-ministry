import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { SchedulesGrid } from "@/components/schedules/schedules-grid";

const startsAt = new Date("2026-11-29T22:00:00.000Z");
const endsAt = new Date("2026-11-30T00:00:00.000Z");

const event = {
  id: "event-1",
  title: "Culto de Celebração",
  startsAt,
  endsAt,
  functions: [
    { departmentId: "dept-1", functionId: "fn-vocal" },
    { departmentId: "dept-1", functionId: "fn-bateria" },
  ],
  departments: [
    {
      departmentId: "dept-1",
      department: {
        name: "Louvor",
        functions: [
          { id: "fn-vocal", name: "Vocal" },
          { id: "fn-bateria", name: "Bateria" },
        ],
      },
    },
  ],
  schedule: {
    assignments: [
      {
        id: "as-1",
        departmentId: "dept-1",
        functionId: "fn-vocal",
        person: { name: "Ana Paula", user: null },
      },
    ],
  },
} as unknown as Parameters<typeof SchedulesGrid>[0]["events"][number];

describe("SchedulesGrid", () => {
  test("monta a grade função × encontro com nomes e vagas", () => {
    const markup = renderToStaticMarkup(
      createElement(SchedulesGrid, { events: [event] }),
    );

    expect(markup).toContain("Mesa de escalas");
    expect(markup).toContain("Vocal");
    expect(markup).toContain("Bateria");
    expect(markup).toContain("Louvor");
    expect(markup).toContain("Ana Paula");
    expect(markup).toContain("AP");
    expect(markup).toContain("Vaga");
    expect(markup).toContain("1 vaga aberta");
    expect(markup).toContain('href="/events/event-1"');
    expect(markup).not.toMatch(/#[0-9a-fA-F]{6}/);
  });

  test("sem encontros não renderiza nada", () => {
    expect(
      renderToStaticMarkup(createElement(SchedulesGrid, { events: [] })),
    ).toBe("");
  });
});
