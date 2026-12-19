import { afterAll, describe, expect, it, mock } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { ScheduleSummary } from "@/components/schedules/schedule-summary";
import type { DepartmentCoverage } from "@/lib/events-pure";

let currentPathname = "/schedules";
let currentSearch = "";

mock.module("next/navigation", () => ({
  usePathname: () => currentPathname,
  useSearchParams: () => new URLSearchParams(currentSearch),
  useRouter: () => {
    throw new Error("SchedulesResults deve usar History API nativa");
  },
}));

afterAll(() => {
  mock.restore();
});

const { SchedulesResults } = await import(
  "@/components/schedules/schedules-results"
);

const startsAt = new Date("2026-12-06T12:00:00.000Z");
const endsAt = new Date("2026-12-06T14:00:00.000Z");

function makeEvent({
  id,
  title,
  location,
  departmentId,
  departmentName,
  functionIds,
  assignedFunctionIds,
}: {
  id: string;
  title: string;
  location: string | null;
  departmentId: string;
  departmentName: string;
  functionIds: string[];
  assignedFunctionIds: string[];
}): ScheduleSummary {
  return {
    id,
    title,
    location,
    startsAt,
    endsAt,
    departments: [
      {
        departmentId,
        department: {
          name: departmentName,
          functions: functionIds.map((functionId) => ({
            id: functionId,
            name: functionId,
          })),
        },
      },
    ],
    functions: functionIds.map((functionId) => ({
      departmentId,
      functionId,
    })),
    schedule: {
      assignments: assignedFunctionIds.map((functionId, index) => ({
        id: `${id}-as-${index + 1}`,
        personId: `${id}-person-${index + 1}`,
        departmentId,
        functionId,
        person: {
          name: `Pessoa ${index + 1}`,
          image: null,
          user: null,
        },
      })),
    },
  };
}

const attentionEvent = makeEvent({
  id: "event-attention",
  title: "Culto de Celebração",
  location: "Templo principal",
  departmentId: "dept-louvor",
  departmentName: "Louvor",
  functionIds: ["fn-vocal", "fn-bateria"],
  assignedFunctionIds: ["fn-vocal"],
});

const completeEvent = makeEvent({
  id: "event-complete",
  title: "Culto da Noite",
  location: "Templo principal",
  departmentId: "dept-louvor",
  departmentName: "Louvor",
  functionIds: ["fn-vocal", "fn-bateria"],
  assignedFunctionIds: ["fn-vocal", "fn-bateria"],
});

const soundEvent = makeEvent({
  id: "event-som",
  title: "Culto Jovem",
  location: "Salão",
  departmentId: "dept-som",
  departmentName: "Som",
  functionIds: ["fn-mesa"],
  assignedFunctionIds: [],
});

const departments = [
  { id: "dept-louvor", name: "Louvor" },
  { id: "dept-som", name: "Som" },
];

const coverageBoard: DepartmentCoverage[] = [
  {
    departmentId: "dept-louvor",
    departmentName: "Louvor",
    eventsCount: 2,
    totalSlots: 4,
    coveredSlots: 3,
    eventsWithGaps: 1,
    nextGap: null,
  },
  {
    departmentId: "dept-som",
    departmentName: "Som",
    eventsCount: 1,
    totalSlots: 0,
    coveredSlots: 0,
    eventsWithGaps: 0,
    nextGap: null,
  },
];

function renderResults({
  upcoming = [attentionEvent, completeEvent, soundEvent],
  past = [],
  departmentOptions = departments,
  board = coverageBoard,
}: {
  upcoming?: ScheduleSummary[];
  past?: ScheduleSummary[];
  departmentOptions?: { id: string; name: string }[];
  board?: DepartmentCoverage[];
} = {}) {
  return renderToStaticMarkup(
    createElement(SchedulesResults, {
      upcoming,
      past,
      departments: departmentOptions,
      coverageBoard: board,
    }),
  );
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function pressedState(markup: string, label: string) {
  const match = markup.match(
    new RegExp(
      `aria-pressed="(true|false)"[^>]*>${escapeRegExp(label)}(?:<!-- -->)?<span`,
    ),
  );
  return match?.[1];
}

function coverageCount(markup: string, label: string) {
  const match = markup.match(
    new RegExp(
      `${escapeRegExp(label)}(?:<!-- -->)?<span[^>]*>(\\d+)<\\/span>`,
    ),
  );
  return match?.[1];
}

describe("SchedulesResults", () => {
  it("renderiza o estado padrão (atenção) filtrando localmente e preservando a tela", () => {
    currentPathname = "/schedules";
    currentSearch = "";

    const markup = renderResults();

    expect(markup).toContain("Cobertura por departamento");
    expect(markup).toContain("1 pendência");
    expect(markup).toContain("Sem funções");
    expect(markup).toContain("Histórico");
    expect(markup).toContain("Próximas escalas");
    expect(markup).toContain("2 de 3 encontros");
    expect(markup).toContain("Mesa de escalas");
    expect(markup).toContain("Culto de Celebração");
    expect(markup).toContain("Culto Jovem");
    expect(markup).not.toContain("Culto da Noite");

    expect(pressedState(markup, "Precisam de atenção")).toBe("true");
    expect(pressedState(markup, "Completas")).toBe("false");
    expect(pressedState(markup, "Todas")).toBe("false");
    expect(coverageCount(markup, "Precisam de atenção")).toBe("2");
    expect(coverageCount(markup, "Completas")).toBe("1");
    expect(coverageCount(markup, "Todas")).toBe("3");

    expect(markup).toContain('role="group"');
    expect(markup).toContain('aria-label="Filtrar escalas"');
    expect(markup).toContain('placeholder="Buscar escala por encontro"');
    expect(markup).toContain('aria-label="Buscar encontros"');
    expect(markup).toContain('aria-label="Filtrar por departamento"');
    expect(markup).toContain("Todos os departamentos");
    expect(markup).toContain("Louvor");
    expect(markup).toContain("Som");
    expect(markup).not.toContain("Limpar");
    expect(markup).not.toMatch(/#[0-9a-fA-F]{6}/);
  });

  it("filtra por completas, departamento e busca a partir da URL", () => {
    currentSearch = "coverage=complete";
    const completeMarkup = renderResults();
    expect(completeMarkup).toContain("Culto da Noite");
    expect(completeMarkup).not.toContain("Culto de Celebração");
    expect(completeMarkup).not.toContain("Culto Jovem");
    expect(completeMarkup).toContain("1 de 3 encontros");
    expect(pressedState(completeMarkup, "Completas")).toBe("true");

    currentSearch = "coverage=all&department=dept-som";
    const departmentMarkup = renderResults();
    expect(departmentMarkup).toContain("Culto Jovem");
    expect(departmentMarkup).not.toContain("Culto de Celebração");
    expect(departmentMarkup).not.toContain("Culto da Noite");
    expect(departmentMarkup).toContain("1 de 3 encontros");
    expect(departmentMarkup).toContain("Limpar");

    currentSearch = "coverage=all&q=noite";
    const searchMarkup = renderResults();
    expect(searchMarkup).toContain("Culto da Noite");
    expect(searchMarkup).not.toContain("Culto de Celebração");
    expect(searchMarkup).not.toContain("Culto Jovem");
    expect(searchMarkup).toContain("1 de 3 encontros");
    expect(searchMarkup).toContain('value="noite"');
    expect(searchMarkup).toContain("Limpar");
  });

  it("mostra o estado vazio quando não há encontros futuros", () => {
    currentSearch = "";
    const markup = renderResults({ upcoming: [], board: [] });

    expect(markup).toContain("nenhum encontro futuro");
    expect(markup).toContain("Nenhum encontro futuro publicado");
    expect(markup).toContain(
      "Quando um culto ou evento for marcado, as próximas escalas aparecem aqui.",
    );
    expect(markup).toContain("Histórico");
    expect(markup).not.toContain("Mesa de escalas");
    expect(coverageCount(markup, "Todas")).toBe("0");
  });

  it("mostra o estado vazio filtrado com link para ver todas as escalas", () => {
    currentSearch = "";
    const attentionMarkup = renderResults({ upcoming: [completeEvent] });
    expect(attentionMarkup).toContain("Nenhuma escala com estes filtros");
    expect(attentionMarkup).toContain(
      "Todas as escalas dos próximos encontros estão completas.",
    );
    expect(attentionMarkup).toContain('href="/schedules?coverage=all"');
    expect(attentionMarkup).toContain("Ver todas as escalas");
    expect(attentionMarkup).not.toContain("Mesa de escalas");

    currentSearch = "coverage=all&q=inexistente";
    const searchMarkup = renderResults({ upcoming: [attentionEvent] });
    expect(searchMarkup).toContain("Nenhuma escala com estes filtros");
    expect(searchMarkup).toContain(
      "Ajuste a busca ou o departamento para ver outras escalas.",
    );
    expect(searchMarkup).toContain('href="/schedules?coverage=all"');
    expect(searchMarkup).toContain("Ver todas as escalas");
  });
});

describe("SchedulesResults e página de escalas", () => {
  const resultsSource = readFileSync(
    join(import.meta.dir, "../schedules-results.tsx"),
    "utf8",
  ).replaceAll("\r\n", "\n");
  const pageSource = readFileSync(
    join(import.meta.dir, "../../../app/(app)/schedules/page.tsx"),
    "utf8",
  ).replaceAll("\r\n", "\n");

  it("faz a sincronização de URL no cliente com History API nativa, sem router.replace", () => {
    expect(resultsSource).toContain('"use client"');
    expect(resultsSource).toContain("usePathname()");
    expect(resultsSource).toContain("useSearchParams()");
    expect(resultsSource).toContain("parseSchedulesFilters(searchParams)");
    expect(resultsSource).toContain("buildSchedulesHref(pathname, currentSearch");
    expect(resultsSource).toContain("window.history.pushState");
    expect(resultsSource).toContain("window.history.replaceState");
    expect(resultsSource).not.toContain("useRouter");
    expect(resultsSource).not.toContain("router.replace");
    expect(resultsSource).toContain("window.setTimeout");
    expect(resultsSource).toContain(
      "updateParams({ q: term.trim() || undefined }, { replace: true })",
    );
    expect(resultsSource).toContain(
      "updateParams({ ...patch, q: pendingQuery })",
    );
    expect(resultsSource).toContain(
      "applySearch({ coverage: option.value })",
    );
    expect(resultsSource).toContain("event.preventDefault()");
    expect(resultsSource).toContain("count={past.length}");
    expect(resultsSource).toContain("<ScheduleList events={past} past />");
    expect(resultsSource).toContain("eventsCount={upcoming.length}");
    expect(resultsSource).toContain('href="/schedules?coverage=all"');
  });

  it("mantém auth, ramo de membro e projeção compacta no servidor", () => {
    expect(pageSource).toContain("await connection()");
    expect(pageSource).toContain('can("schedules", "read")');
    expect(pageSource).toContain("if (!isAdmin)");
    expect(pageSource).toContain("<MemberSchedules");
    expect(pageSource).toContain("projectScheduleSummaries(upcoming)");
    expect(pageSource).toContain("projectScheduleSummaries(past)");
    expect(pageSource).toContain(
      "buildDepartmentCoverage(upcoming, departmentOptions)",
    );
    expect(pageSource).toContain("<SchedulesResults");
    expect(pageSource).not.toContain("searchParams");
    expect(pageSource).not.toContain("filterEvents");
    expect(pageSource).not.toContain("coverageCounts");
    expect(pageSource).not.toContain("parseCoverageFilter");
    expect(pageSource).not.toContain("<EventFilters");
    expect(pageSource).not.toContain("<ScheduleList");
    expect(pageSource).not.toContain("<SchedulesGrid");
    expect(pageSource).not.toContain("<DepartmentCoverageBoard");
    expect(pageSource).not.toContain("<PastEventsSheet");
  });
});
