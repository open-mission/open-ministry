import { describe, expect, test } from "bun:test";

import { summarizeFunctionCoverage } from "@/lib/events-pure";

describe("summarizeFunctionCoverage", () => {
  const functions = [
    { functionId: "vocal" },
    { functionId: "guitarra" },
    { functionId: "bateria" },
    { functionId: "projecao" },
  ];

  test("conta funções cobertas uma única vez mesmo com duas pessoas na mesma função", () => {
    const result = summarizeFunctionCoverage(
      [
        { functionId: "vocal" },
        { functionId: "vocal" },
        { functionId: "guitarra" },
      ],
      functions,
    );

    expect(result).toEqual({ total: 4, covered: 2, open: 2 });
  });

  test("equipe completa quando todas as funções têm alguém", () => {
    const result = summarizeFunctionCoverage(
      functions.map((item) => ({ functionId: item.functionId })),
      functions,
    );

    expect(result).toEqual({ total: 4, covered: 4, open: 0 });
  });

  test("encontro sem funções configuradas não gera vaga fantasma", () => {
    expect(summarizeFunctionCoverage([], [])).toEqual({
      total: 0,
      covered: 0,
      open: 0,
    });
  });

  test("escala com função removida do evento não passa do total", () => {
    const result = summarizeFunctionCoverage(
      [{ functionId: "vocal" }, { functionId: "funcao-antiga" }],
      [{ functionId: "vocal" }],
    );

    expect(result.covered).toBe(1);
    expect(result.open).toBe(0);
  });
});
