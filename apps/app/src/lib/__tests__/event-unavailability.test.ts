import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { buildEventUnavailability } from "@/lib/event-unavailability";

const entry = (overrides: Partial<Parameters<typeof buildEventUnavailability>[0][number]>) => ({
  personId: "person-1",
  personName: "Ana",
  date: "2026-11-29",
  isBlocked: true,
  reason: null,
  allDay: false,
  periods: ["evening" as const],
  ...overrides,
});

describe("buildEventUnavailability", () => {
  test("período que bate bloqueia a pessoa", () => {
    const map = buildEventUnavailability([entry({})], {
      date: "2026-11-29",
      period: "evening",
    });
    expect(map["person-1"]).toEqual({
      isBlocked: true,
      reason: "Indisponível nesta data",
    });
  });

  test("bloqueio só à noite não marca o culto da manhã", () => {
    const map = buildEventUnavailability(
      [entry({ periods: ["evening"], allDay: false })],
      { date: "2026-11-29", period: "morning" },
    );
    expect(map["person-1"]).toBeUndefined();
  });

  test("allDay bloqueia em qualquer período", () => {
    for (const period of ["morning", "afternoon", "evening"] as const) {
      const map = buildEventUnavailability(
        [entry({ allDay: true, periods: [] })],
        { date: "2026-11-29", period },
      );
      expect(map["person-1"]?.isBlocked).toBe(true);
    }
  });

  test("ignora datas de outro dia e preserva o motivo", () => {
    const map = buildEventUnavailability(
      [entry({ date: "2026-11-30", reason: "Viagem" })],
      { date: "2026-11-29", period: "evening" },
    );
    expect(Object.keys(map)).toHaveLength(0);

    const withReason = buildEventUnavailability(
      [entry({ reason: "Viagem" })],
      { date: "2026-11-29", period: "evening" },
    );
    expect(withReason["person-1"]?.reason).toBe("Viagem");
  });
});

describe("telas na v1", () => {
  const appRoot = join(import.meta.dir, "../..");
  const screens = [
    "app/(app)/settings/page.tsx",
    "app/(app)/calendar/page.tsx",
    "app/(app)/events/[eventId]/page.tsx",
    "app/(app)/departments/[departmentId]/page.tsx",
    "components/jobs/jobs-console.tsx",
  ];

  test("nenhuma das cinco telas importa server actions", () => {
    for (const file of screens) {
      const source = readFileSync(join(appRoot, file), "utf8");
      expect(source, file).not.toContain("@/app/actions");
    }
  });
});
