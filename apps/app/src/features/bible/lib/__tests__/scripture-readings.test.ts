import { describe, expect, it } from "bun:test";

import {
  buildSundayReadings,
  extractPassage,
  parseScriptureReference,
} from "@/features/bible/lib/scripture-readings";

describe("passagens do domingo — parser do cronograma", () => {
  it("reconhece a referência que abre o título", () => {
    expect(parseScriptureReference("João 15:1-8")).toEqual({
      reference: "João 15:1-8",
      note: null,
    });

    expect(parseScriptureReference("Salmos 100:1-5 — louvor de entrada")).toEqual(
      {
        reference: "Salmos 100:1-5",
        note: "louvor de entrada",
      },
    );
  });

  it("aceita livro numerado e capítulo sem versículo", () => {
    expect(parseScriptureReference("1 Coríntios 13:4-7")?.reference).toBe(
      "1 Coríntios 13:4-7",
    );
    expect(parseScriptureReference("Salmos 23")?.reference).toBe("Salmos 23");
  });

  it("strips os prefixos que o cronograma usa antes da leitura", () => {
    expect(parseScriptureReference("Leitura bíblica: João 15:1-8")).toEqual({
      reference: "João 15:1-8",
      note: null,
    });
    expect(parseScriptureReference("Passagem — Salmos 100:1-5")?.reference).toBe(
      "Salmos 100:1-5",
    );
  });

  it("recusa título sem referência, para não inventar passagem", () => {
    expect(parseScriptureReference("Louvor: Jesus em tua presença")).toBeNull();
    expect(parseScriptureReference("Avisos e oração")).toBeNull();
    expect(parseScriptureReference("")).toBeNull();
    expect(parseScriptureReference("Sermão: A vinha")).toBeNull();
  });

  it("cai para a descrição quando o título não traz referência", () => {
    expect(
      extractPassage({
        title: "Momento de leitura",
        description: "Hebreus 11:1-3",
      }),
    ).toEqual({ reference: "Hebreus 11:1-3", note: null });
  });
});

describe("passagens do domingo — lista do cartão", () => {
  const items = [
    { id: "a", title: "João 15:1-8", description: null },
    { id: "b", title: "Louvor de abertura", description: null },
    { id: "c", title: "Salmos 100:1-5 — ação de graças", description: null },
    { id: "d", title: "joão 15:1-8", description: null },
  ];

  it("mantém só o que é passagem e remove repetição", () => {
    expect(buildSundayReadings(items)).toEqual([
      { id: "a", reference: "João 15:1-8", note: null },
      {
        id: "c",
        reference: "Salmos 100:1-5",
        note: "ação de graças",
      },
    ]);
  });

  it("respeita o limite de itens", () => {
    expect(buildSundayReadings(items, 1)).toHaveLength(1);
  });

  it("devolve lista vazia quando o cronograma não tem leitura", () => {
    expect(
      buildSundayReadings([{ id: "x", title: "Avisos", description: null }]),
    ).toEqual([]);
  });
});