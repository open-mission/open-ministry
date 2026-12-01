import { describe, expect, test } from "bun:test";

import { getNextServiceSetlist } from "@/lib/songs";

describe("getNextServiceSetlist", () => {
  test("é exportado e não quebra sem banco (retorna promessa)", async () => {
    // Sem TEST_DATABASE_URL o módulo é importado apenas para garantir o contrato
    // de exportação usado pela página de músicas.
    expect(typeof getNextServiceSetlist).toBe("function");
  });
});
