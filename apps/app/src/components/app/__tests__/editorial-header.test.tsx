import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { EditorialHeader } from "@/components/app/editorial-header";

describe("EditorialHeader", () => {
  test("renderiza kicker, título em Fraunces e descrição com tokens Santuário", () => {
    const markup = renderToStaticMarkup(
      createElement(EditorialHeader, {
        kicker: "Escalas & disponibilidade",
        title: "Disponibilidade",
        description: "Informe quando você pode servir.",
      }),
    );

    expect(markup).toContain("Escalas &amp; disponibilidade");
    expect(markup).toContain("Disponibilidade");
    expect(markup).toContain("font-santuario-display");
    expect(markup).toContain("text-santuario-tinta");
    expect(markup).toContain("text-santuario-tinta-suave");
    expect(markup).toContain("uppercase");
    expect(markup).not.toMatch(/#[0-9a-fA-F]{6}/);
  });

  test("sem kicker nem ações o cabeçalho não cria elementos vazios", () => {
    const markup = renderToStaticMarkup(
      createElement(EditorialHeader, { title: "Agenda" }),
    );

    expect(markup).toContain("Agenda");
    expect(markup).not.toContain("uppercase");
  });
});
