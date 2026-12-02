import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";

describe("Ilustrações do evento (frames 2.5 / 1.13)", () => {
  const appRoot = join(import.meta.dir, "../../../..");
  const page = readFileSync(
    join(appRoot, "src/app/(app)/events/[eventId]/page.tsx"),
    "utf8",
  );

  test("usa a arte panorâmica no desktop e a clara no mobile", () => {
    expect(page).toContain("/illustrations/sanctuary-panoramic.png");
    expect(page).toContain("/illustrations/sanctuary-light.png");
    expect(page).toContain("hidden shrink-0 rounded-2xl lg:block");
    // No celular a arte fica ancorada no canto do título.
    expect(page).toContain("absolute top-0 right-0 rounded-xl sm:hidden");
  });

  test("os arquivos existem no public", () => {
    for (const file of [
      "public/illustrations/sanctuary-panoramic.png",
      "public/illustrations/sanctuary-light.png",
    ]) {
      expect(existsSync(join(appRoot, file)), file).toBe(true);
    }
  });

  test("a ilustração é decorativa para leitores de tela", () => {
    expect(page).toContain('alt=""');
  });
});
