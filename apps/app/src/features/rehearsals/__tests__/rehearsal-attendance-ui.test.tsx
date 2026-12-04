import { describe, expect, it } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  RehearsalAttendanceCard,
  attendanceLabel,
  nextAttendanceStatus,
  type AttendanceEntry,
} from "@/features/rehearsals/components/rehearsal-attendance-card";
import { RehearsalLeaderNote } from "@/features/rehearsals/components/rehearsal-leader-note";

const COMPONENTS_DIR = join(import.meta.dir, "../components");

const entries: AttendanceEntry[] = [
  {
    personId: "p1",
    name: "Lucas Mendes",
    avatarUrl: null,
    functionLabel: "Guitarra & Direção",
    isLeader: true,
    status: "present",
  },
  {
    personId: "p2",
    name: "Ana Beatriz",
    avatarUrl: null,
    functionLabel: "Vocal Principal",
    isLeader: false,
    status: "pending",
  },
];

function renderCard(props: {
  entries?: AttendanceEntry[];
  canMark?: boolean;
}) {
  return renderToStaticMarkup(
    createElement(RehearsalAttendanceCard, {
      entries: props.entries ?? entries,
      canMark: props.canMark ?? true,
      savingPersonId: null,
      onToggle: () => undefined,
      departmentHref: "/departments/dept-1",
    }),
  );
}

describe("Presença da Banda — D.6 / 1.14", () => {
  it("mostra quórum, nome, função e estado de cada pessoa", () => {
    const markup = renderCard({});

    expect(markup).toContain("Presença da Banda");
    expect(markup).toContain("1 de 2 na sala");
    expect(markup).toContain("Lucas Mendes");
    expect(markup).toContain("Guitarra &amp; Direção");
    expect(markup).toContain("Na sala");
    expect(markup).toContain("A caminho");
  });

  it("vira botão com alvo de 44px para quem gerencia o ensaio", () => {
    const markup = renderCard({ canMark: true });

    expect(markup).toContain("<button");
    expect(markup).toContain("Tocar para marcar ausente");
    expect(markup).toContain("min-h-12");
  });

  it("fica somente leitura para quem não lidera", () => {
    const markup = renderCard({ canMark: false });

    expect(markup).not.toContain("Tocar para marcar");
    expect(markup).toContain("A liderança do departamento marca a presença");
  });

  it("diz que ninguém está escalado em vez de mostrar cartão fantasma", () => {
    const markup = renderCard({ entries: [] });

    expect(markup).toContain("Ninguém escalado neste ensaio");
    expect(markup).toContain('href="/departments/dept-1"');
    expect(markup).not.toContain("na sala");
  });

  it("alterna a caminho → na sala → ausente", () => {
    expect(nextAttendanceStatus("pending")).toBe("present");
    expect(nextAttendanceStatus("present")).toBe("absent");
    expect(nextAttendanceStatus("absent")).toBe("pending");
    expect(attendanceLabel("present")).toBe("Na sala");
    expect(attendanceLabel("pending")).toBe("A caminho");
    expect(attendanceLabel("absent")).toBe("Ausente");
  });
});

describe("Bilhete do líder", () => {
  it("usa a descrição do ensaio como bilhete", () => {
    const markup = renderToStaticMarkup(
      createElement(RehearsalLeaderNote, {
        note: "Segurem 4 compassos só no pad antes da bateria.",
        leaderName: "Lucas",
        rosterCount: 8,
        canEdit: true,
        onEdit: () => undefined,
      }),
    );

    expect(markup).toContain("Bilhete do líder · Lucas");
    expect(markup).toContain("Segurem 4 compassos");
    expect(markup).toContain("Editar");
  });

  it("não renderiza bilhete vazio para quem não edita", () => {
    const markup = renderToStaticMarkup(
      createElement(RehearsalLeaderNote, {
        note: null,
        leaderName: "Lucas",
        rosterCount: 8,
        canEdit: false,
      }),
    );

    expect(markup).toBe("");
  });

  it("convida a escrever quando quem vê pode editar", () => {
    const markup = renderToStaticMarkup(
      createElement(RehearsalLeaderNote, {
        note: "   ",
        leaderName: null,
        rosterCount: 0,
        canEdit: true,
        onEdit: () => undefined,
      }),
    );

    expect(markup).toContain("Nenhuma orientação escrita");
    expect(markup).toContain("Escrever");
  });
});

describe("Estúdio do ensaio — contrato e padrão Santuário", () => {
  const files = readdirSync(COMPONENTS_DIR).filter((entry) =>
    /rehearsal-(panel|attendance-card|leader-note)\.tsx$/.test(entry),
  );

  it("marca presença pelo endpoint v1, não por escrita direta no banco", () => {
    const source = readFileSync(
      join(COMPONENTS_DIR, "rehearsal-panel.tsx"),
      "utf8",
    );

    expect(source).toContain("`/rehearsals/${rehearsal.id}/attendance`");
    expect(source).toContain('method: "POST"');
    expect(source).toContain("router.refresh()");
    expect(source).not.toContain("justified");
  });

  it("não introduz cor literal nem piso tipográfico abaixo de 11px", () => {
    for (const file of files) {
      const source = readFileSync(join(COMPONENTS_DIR, file), "utf8");
      expect(source.match(/#[0-9a-fA-F]{6}\b/g), `${file}`).toBeNull();
      expect(source.match(/text-\[0\.\d+rem\]/g), `${file}`).toBeNull();
    }
  });

  it("usa os tokens do estúdio", () => {
    const source = readFileSync(
      join(COMPONENTS_DIR, "rehearsal-panel.tsx"),
      "utf8",
    );

    expect(source).toContain("bg-santuario-estudio-fundo");
    expect(source).toContain("bg-santuario-estudio-card");
    expect(source.endsWith("\n")).toBe(true);
    expect(statSync(join(COMPONENTS_DIR, "rehearsal-panel.tsx")).size).toBeGreaterThan(0);
  });
});
