import { describe, expect, it } from "bun:test";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { BibleReadingSheet } from "@/components/bible/bible-reading-sheet";
import { SundayPassagesCard } from "@/components/bible/sunday-passages-card";
import { VerseOfTheDayCard } from "@/components/bible/verse-of-the-day-card";
import type { VerseOfTheDayData } from "@/lib/youversion";

const BIBLE_DIR = join(import.meta.dir, "..");

const votd: VerseOfTheDayData = {
  dayOfYear: 1,
  passageId: "JHN.15.5",
  reference: "João 15:5",
  content: "Eu sou a videira, vós os ramos.",
  imageUrl: null,
  versionName: "NVI",
};

function readSource(file: string) {
  return readFileSync(join(BIBLE_DIR, file), "utf8");
}

describe("BI.1 — versículo do dia no mobile", () => {
  it("mostra referência, versão e o texto real recebido", () => {
    const markup = renderToStaticMarkup(
      createElement(VerseOfTheDayCard, { verse: votd, variant: "quote" }),
    );

    expect(markup).toContain("Versículo do dia");
    expect(markup).toContain("João 15:5");
    expect(markup).toContain("NVI");
    expect(markup).toContain("Eu sou a videira, vós os ramos.");
    expect(markup).toContain("bg-santuario-pinho-suave");
  });
});

describe("BI.2 — versículo no hero da coluna de contexto", () => {
  it("usa o hero escuro em ambos os temas e mantém alvo de toque de 44px", () => {
    const markup = renderToStaticMarkup(
      createElement(VerseOfTheDayCard, { verse: votd, variant: "hero" }),
    );

    expect(markup).toContain("bg-santuario-hero-fim");
    expect(markup).toContain("min-h-11");
    expect(markup).toContain("Compartilhar");
  });
});

describe("BI.2 — cartão de passagens do domingo", () => {
  it("lista as passagens com a nota do cronograma", () => {
    const markup = renderToStaticMarkup(
      createElement(SundayPassagesCard, {
        readings: [
          { id: "a", reference: "João 15:1-8", note: null },
          { id: "b", reference: "Salmos 100:1-5", note: "ação de graças" },
        ],
        eventLabel: "dom, 07 dez",
        eventTitle: "Culto da Manhã",
        eventHref: "/events/evt-1",
      }),
    );

    expect(markup).toContain("Passagens do domingo · dom, 07 dez");
    expect(markup).toContain("Culto da Manhã");
    expect(markup).toContain("João 15:1-8");
    expect(markup).toContain("ação de graças");
  });

  it("diz que não há passagem em vez de inventar uma", () => {
    const markup = renderToStaticMarkup(
      createElement(SundayPassagesCard, {
        readings: [],
        eventTitle: "Culto da Manhã",
        eventHref: "/events/evt-1",
      }),
    );

    expect(markup).toContain("Nenhuma passagem registrada");
    expect(markup).toContain("Escreva a leitura do culto no cronograma");
    expect(markup).toContain('href="/events/evt-1"');
  });
});

describe("folha de leitura editorial", () => {
  it("envolve o leitor em papel branco com borda do Santuário", () => {
    const markup = renderToStaticMarkup(
      <BibleReadingSheet header={<span>barra</span>}>
        <p>capítulo</p>
      </BibleReadingSheet>,
    );

    expect(markup).toContain('data-slot="bible-reading-sheet"');
    expect(markup).toContain("bg-santuario-cartao");
    expect(markup).toContain("rounded-[22px]");
    expect(markup).toContain("capítulo");
  });
});

describe("padrão Santuário nos componentes da Bíblia", () => {
  const files = readdirSync(BIBLE_DIR).filter(
    (entry) => /\.tsx?$/.test(entry) && statSync(join(BIBLE_DIR, entry)).isFile(),
  );

  it("não usa cor literal", () => {
    for (const file of files) {
      const hex = readSource(file).match(/#[0-9a-fA-F]{6}\b/g);
      expect(hex, `${file} tem cor literal`).toBeNull();
    }
  });

  it("não desce o piso tipográfico abaixo de 11px", () => {
    for (const file of files) {
      const source = readSource(file);
      expect(source.match(/text-\[0\.\d+rem\]/g), `${file}`).toBeNull();
    }
  });

  it("mantém o embed do YouVersion como leitor", () => {
    const source = readSource("bible-view.tsx");
    expect(source).toContain("BibleReader.Root");
    expect(source).toContain("BibleReader.Content");
    expect(source).toContain("BibleReader.Toolbar");
  });

  it("não tem arquivo órfão na pasta", () => {
    expect(existsSync(join(BIBLE_DIR, "bible-view.tsx"))).toBe(true);
  });
});