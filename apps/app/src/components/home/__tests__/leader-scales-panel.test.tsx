import { describe, expect, it, mock } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { MyServiceItem } from "@/components/home/leader-scales-panel";
import { experienceLabel } from "@/features/home/lib/leader-coverage-types";

mock.module("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
  redirect: () => undefined,
}));

const { LeaderScalesPanel } = await import(
  "@/components/home/leader-scales-panel"
);

const services = [
  {
    eventId: "event-1",
    title: "Culto de Celebração",
    startsAt: new Date("2026-12-06T12:00:00.000Z"),
    endsAt: new Date("2026-12-06T14:00:00.000Z"),
    total: 8,
    filled: 6,
    open: 2,
    openSlots: [
      {
        departmentId: "dep-1",
        departmentName: "Louvor",
        functionId: "fn-projecao",
        functionName: "Projeção",
      },
      {
        departmentId: "dep-1",
        departmentName: "Louvor",
        functionId: "fn-bateria",
        functionName: "Bateria",
      },
    ],
    assignedPersonIds: ["person-1"],
    unavailablePersonIds: ["person-3"],
  },
  {
    eventId: "event-2",
    title: "Culto da noite",
    startsAt: new Date("2026-12-06T22:00:00.000Z"),
    endsAt: new Date("2026-12-07T00:00:00.000Z"),
    total: 4,
    filled: 4,
    open: 0,
    openSlots: [],
    assignedPersonIds: [],
    unavailablePersonIds: [],
  },
];

const volunteers = [
  {
    personId: "person-2",
    name: "Gabriel Costa",
    avatarUrl: null,
    departmentId: "dep-1",
    departmentName: "Louvor",
    functionIds: ["fn-projecao"],
    experienceLevel: "advanced",
    monthAssignments: 0,
  },
];

const myServices: MyServiceItem[] = [
  {
    eventId: "event-9",
    title: "Culto da manhã",
    startsAt: "2026-12-06T12:00:00.000Z",
    departmentName: "Louvor",
    functionName: "Guitarra",
    placeLabel: "Templo",
  },
];

function renderPanel(props: {
  canLead?: boolean;
  myServices?: MyServiceItem[];
  services?: typeof services;
}) {
  return renderToStaticMarkup(
    createElement(LeaderScalesPanel, {
      services: props.services ?? services,
      volunteers,
      myServices: props.myServices ?? [],
      canLead: props.canLead ?? true,
    }),
  );
}

describe("Visão do Líder — chave Meu / Liderar", () => {
  it("sem permissão de liderança não mostra a chave", () => {
    const markup = renderPanel({ canLead: false });

    expect(markup).toContain("Escalas");
    expect(markup).not.toContain(">Liderar<");
    expect(markup).not.toContain(">Meu serviço<");
    expect(markup).toContain("Você não está escalado nos próximos encontros");
  });

  it("mostra meu serviço quando a pessoa tem escala marcada", () => {
    const markup = renderPanel({ myServices });

    expect(markup).toContain("Meu serviço");
    expect(markup).toContain("Liderar");
    expect(markup).toContain("Culto da manhã");
    expect(markup).toContain("Guitarra");
    expect(markup).toContain('href="/events/event-9"');
  });

  it("abre no modo de liderança quando não há escala própria", () => {
    const markup = renderPanel({});

    expect(markup).toContain("Liderar");
    expect(markup).toContain("Culto de Celebração");
    expect(markup).toContain("6 de 8 funções preenchidas");
    expect(markup).toContain("2 vagas");
    expect(markup).toContain("Faltam:");
    expect(markup).toContain("Projeção");
    expect(markup).toContain("Bateria");
  });

  it("mostra a cobertura de cada culto no seletor", () => {
    const markup = renderPanel({});

    expect(markup).toContain("6/8 · 2 vagas");
    expect(markup).toContain("4/4 ok");
    expect(markup).toContain('data-slot="coverage-bar"');
  });

  it("avisa quando não há encontro para escalar", () => {
    const markup = renderPanel({ services: [] });

    expect(markup).toContain("Nenhum encontro dos seus departamentos");
  });
});

describe("Visão do Líder — padrão Santuário", () => {
  const source = readFileSync(
    join(import.meta.dir, "../leader-scales-panel.tsx"),
    "utf8",
  );

  it("não usa cor literal nem piso tipográfico abaixo de 11px", () => {
    expect(source.match(/#[0-9a-fA-F]{6}\b/g)).toBeNull();
    expect(source.match(/text-\[0\.\d+rem\]/g)).toBeNull();
  });

  it("mantém alvos de toque de 44px nas ações", () => {
    expect(source).toContain("min-h-11");
    expect(source).toContain('side="bottom"');
  });

  it("escala pela server action existente, com isolamento por evento", () => {
    expect(source).toContain("saveScheduleAssignmentAction");
    expect(source).toContain('formData.set("eventId"');
    expect(source).toContain('formData.set("departmentId"');
  });
});

describe("experiência do voluntário", () => {
  it("traduz os níveis cadastrados", () => {
    expect(experienceLabel("advanced")).toBe("Experiente");
    expect(experienceLabel("beginner")).toBe("Em treinamento");
    expect(experienceLabel("intermediate")).toBe("Intermediário");
    expect(experienceLabel(null)).toBeNull();
  });
});
