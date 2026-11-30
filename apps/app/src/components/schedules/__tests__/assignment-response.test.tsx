import { afterEach, describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { AssignmentResponseActions } from "@/components/schedules/assignment-response";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("AssignmentResponseActions", () => {
  test("oferece confirmar, recusar e pedir substituto com alvos de toque", () => {
    const markup = renderToStaticMarkup(
      createElement(AssignmentResponseActions, { assignmentId: "as-1" }),
    );

    expect(markup).toContain("Confirmar");
    expect(markup).toContain("Não posso");
    expect(markup).toContain("Pedir substituto");
    expect(markup).toContain("min-h-9");
    expect(markup).not.toMatch(/#[0-9a-fA-F]{6}/);
  });
});
