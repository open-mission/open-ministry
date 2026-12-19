import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

import {
  SANTUARIO_CONTRAST,
  SANTUARIO_CSS_VARIABLES,
  SANTUARIO_FORBIDDEN_CONTRAST,
  SANTUARIO_PALETTE,
  SANTUARIO_TOKENS,
  SANTUARIO_TYPOGRAPHY,
} from "@openministry/ui/tokens/santuario-editorial";

const APP_ROOT = resolve(import.meta.dir, "../../../..");
const REPO_ROOT = resolve(APP_ROOT, "../..");
const CSS_FILE = join(REPO_ROOT, "packages/ui/src/styles/santuario-tokens.css");
const BASELINE_FILE = join(import.meta.dir, "hardcoded-colors.baseline.json");

const SCAN_ROOTS = [
  join(REPO_ROOT, "packages/ui/src/components"),
  join(REPO_ROOT, "apps/app/src/components"),
];

/** Luminance relative of a `#RRGGBB` color, per WCAG 2.1. */
function relativeLuminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const [light, dark] = a > b ? [a, b] : [b, a];
  return (light + 0.05) / (dark + 0.05);
}

function collectHexColors(root: string): Map<string, string[]> {
  const found = new Map<string, string[]>();

  const walk = (directory: string) => {
    if (!existsSync(directory)) {
      return;
    }
    for (const entry of readdirSync(directory).sort()) {
      const fullPath = join(directory, entry);
      const stats = statSync(fullPath);
      if (stats.isDirectory()) {
        if (entry === "__tests__" || entry === "node_modules") {
          continue;
        }
        walk(fullPath);
        continue;
      }
      if (!/\.(tsx?|css)$/.test(entry)) {
        continue;
      }
      const content = readFileSync(fullPath, "utf8");
      const matches = content.match(/#[0-9a-fA-F]{6}\b/g);
      if (!matches) {
        continue;
      }
      const key = relative(REPO_ROOT, fullPath).split(sep).join("/");
      found.set(
        key,
        [...new Set(matches.map((hex) => hex.toUpperCase()))].sort(),
      );
    }
  };

  walk(root);
  return found;
}

function currentHardcodedColors(): Map<string, string[]> {
  const current = new Map<string, string[]>();
  for (const root of SCAN_ROOTS) {
    for (const [file, colors] of collectHexColors(root)) {
      current.set(file, colors);
    }
  }
  return current;
}

describe("Santuário Editorial tokens", () => {
  test("CSS declares every canonical variable in :root and .dark", () => {
    const css = readFileSync(CSS_FILE, "utf8");
    const lightBlock = css.split(".dark")[0] ?? "";
    const darkBlock = css.slice(css.indexOf(".dark"));

    for (const variable of Object.values(SANTUARIO_CSS_VARIABLES)) {
      expect(lightBlock).toContain(`${variable}:`);
      expect(darkBlock).toContain(`${variable}:`);
    }
  });

  test("CSS hex values match the typed palette", () => {
    const css = readFileSync(CSS_FILE, "utf8");
    const lightBlock = (css.split(".dark")[0] ?? "").toLowerCase();
    const darkBlock = css.slice(css.indexOf(".dark")).toLowerCase();

    for (const [name, variable] of Object.entries(SANTUARIO_CSS_VARIABLES)) {
      const typedLight =
        SANTUARIO_PALETTE.light[name as keyof typeof SANTUARIO_PALETTE.light];
      const typedDark =
        SANTUARIO_PALETTE.dark[name as keyof typeof SANTUARIO_PALETTE.dark];

      if (typedLight?.startsWith("#")) {
        expect(
          lightBlock,
          `${variable} (light) diverges from SANTUARIO_PALETTE`,
        ).toContain(`${variable}: ${typedLight.toLowerCase()}`);
      }
      if (typedDark?.startsWith("#")) {
        expect(
          darkBlock,
          `${variable} (dark) diverges from SANTUARIO_PALETTE`,
        ).toContain(`${variable}: ${typedDark.toLowerCase()}`);
      }
    }
  });

  test("the brand trio is present with the approved values", () => {
    expect(SANTUARIO_PALETTE.light.pergaminho).toBe("#FBF9F5");
    expect(SANTUARIO_PALETTE.light.alabastro).toBe("#F3F0EA");
    expect(SANTUARIO_PALETTE.light.ouroSagrado).toBe("#D4A843");
    expect(SANTUARIO_PALETTE.dark.pergaminho).toBe("#0F1413");
    expect(SANTUARIO_PALETTE.dark.alabastro).toBe("#1F2A27");
    expect(SANTUARIO_PALETTE.dark.ouroSagrado).toBe("#E5A952");
  });

  test("typography exposes Fraunces, Inter and JetBrains Mono", () => {
    expect(SANTUARIO_TYPOGRAPHY.display).toBe("var(--santuario-fonte-display)");
    expect(SANTUARIO_TYPOGRAPHY.body).toBe("var(--santuario-fonte-corpo)");
    expect(SANTUARIO_TYPOGRAPHY.mono).toBe("var(--santuario-fonte-mono)");

    const css = readFileSync(CSS_FILE, "utf8");
    expect(css).toContain("--santuario-fonte-display: var(--font-display)");
    expect(css).toContain("var(--font-inter");
    expect(css).toContain("--santuario-fonte-mono: var(--font-mono)");
  });

  test("documented contrast pairs pass WCAG AA", () => {
    for (const pair of SANTUARIO_CONTRAST) {
      expect(
        contrastRatio(pair.foreground, pair.background),
        `${pair.usage} (${pair.foreground} on ${pair.background})`,
      ).toBeGreaterThanOrEqual(pair.minRatio);
    }
  });

  test("documented forbidden pairs stay below AA", () => {
    for (const pair of SANTUARIO_FORBIDDEN_CONTRAST) {
      const ratio = contrastRatio(pair.foreground, pair.background);
      expect(ratio, `${pair.foreground} on ${pair.background}`).toBeLessThan(4.5);
      expect(Number(ratio.toFixed(2))).toBe(pair.ratio);
    }
  });

  test("on-hero tokens stay identical in light and dark", () => {
    expect(SANTUARIO_PALETTE.light.sobreHero).toBe("#FDFBF7");
    expect(SANTUARIO_PALETTE.dark.sobreHero).toBe("#FDFBF7");
    expect(SANTUARIO_PALETTE.light.sobreHeroTinta).toBe("#16231A");
    expect(SANTUARIO_PALETTE.dark.sobreHeroTinta).toBe("#16231A");
    expect(
      contrastRatio(SANTUARIO_PALETTE.dark.sobreHero, SANTUARIO_PALETTE.dark.heroFim),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(
        SANTUARIO_PALETTE.dark.sobreHeroTinta,
        SANTUARIO_PALETTE.dark.sobreHero,
      ),
    ).toBeGreaterThanOrEqual(4.5);
  });

  test("legacy palette stays untouched for unmigrated screens", () => {
    expect(SANTUARIO_TOKENS.light.background).toBe("#FBF9F5");
    expect(SANTUARIO_TOKENS.light.paper).toBe("#F4EFE6");
    expect(SANTUARIO_TOKENS.dark.background).toBe("#0F1413");
  });
});

describe("hardcoded colors baseline", () => {
  test("no component introduces a new hardcoded color", () => {
    const baseline = JSON.parse(readFileSync(BASELINE_FILE, "utf8")) as Record<
      string,
      string[]
    >;
    const regressions: string[] = [];

    for (const [file, colors] of currentHardcodedColors()) {
      const allowed = new Set(baseline[file] ?? []);
      for (const color of colors) {
        if (!allowed.has(color)) {
          regressions.push(`${file}: ${color}`);
        }
      }
    }

    expect(regressions, "new hardcoded colors found").toEqual([]);
  });

  test("the baseline has no stale entries", () => {
    const baseline = JSON.parse(readFileSync(BASELINE_FILE, "utf8")) as Record<
      string,
      string[]
    >;
    const current = currentHardcodedColors();

    const stale = Object.keys(baseline).filter((file) => !current.has(file));
    expect(stale, "baseline entries without hardcoded colors").toEqual([]);
  });
});