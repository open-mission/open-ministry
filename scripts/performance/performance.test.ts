import { formatChunkReportMarkdown, formatRouteReportMarkdown } from "./reports.ts";
import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { analyzeNextBuildDir } from "./chunk-analysis.ts";
import {
  assertAllowedBaseUrl,
  classifyAsset,
  compareChunkReports,
  isLoopbackUrl,
  redactRouteForReport,
  summarizeNumbers,
  validateRoutePath,
  type RouteReport,
} from "./metrics.ts";

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "openministry-perf-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("URL and route safety guards", () => {
  test("accepts loopback hosts and rejects remote hosts by default", () => {
    expect(isLoopbackUrl("http://127.0.0.1:3100")).toBe(true);
    expect(isLoopbackUrl("http://localhost:3000")).toBe(true);
    expect(isLoopbackUrl("http://[::1]:3100")).toBe(true);

    expect(isLoopbackUrl("https://app.openministry.example")).toBe(false);
    expect(isLoopbackUrl("http://127.0.0.1.evil.test")).toBe(false);
    expect(isLoopbackUrl("ftp://127.0.0.1:3100")).toBe(false);
    expect(isLoopbackUrl("not-a-url")).toBe(false);

    expect(() =>
      assertAllowedBaseUrl("https://prod.example.com", false),
    ).toThrow(/non-loopback/i);
    expect(
      assertAllowedBaseUrl("https://prod.example.com", true).origin,
    ).toBe("https://prod.example.com");
  });

  test("validates relative route paths and blocks open redirects", () => {
    expect(validateRoutePath("/")).toBe("/");
    expect(validateRoutePath("/calendar?view=month")).toBe("/calendar?view=month");

    expect(() => validateRoutePath("//evil.com")).toThrow();
    expect(() => validateRoutePath("https://evil.com")).toThrow();
    expect(() => validateRoutePath("calendar")).toThrow();
    expect(() => validateRoutePath("   ")).toThrow();
  });

  test("redacts sensitive query parameters in reports", () => {
    expect(
      redactRouteForReport("/settings?scope=church&token=secret123&tab=whatsapp"),
    ).toBe("/settings?scope=church&token=%5BREDACTED%5D&tab=whatsapp");
  });
});

describe("metrics helpers", () => {
  test("computes deterministic summaries for odd and even arrays", () => {
    expect(summarizeNumbers([30, 10, 20])).toEqual({
      count: 3,
      min: 10,
      median: 20,
      max: 30,
      mean: 20,
    });
    expect(summarizeNumbers([40, 10, 30, 20]).median).toBe(25);
    expect(summarizeNumbers([])).toEqual({
      count: 0,
      min: 0,
      median: 0,
      max: 0,
      mean: 0,
    });
  });

  test("classifies static assets properly and separates sourcemaps", () => {
    expect(classifyAsset("static/chunks/app.js")).toBe("js");
    expect(classifyAsset("static/chunks/app.js.map")).toBe("sourcemap");
    expect(classifyAsset("static/chunks/styles.css")).toBe("css");
    expect(classifyAsset("static/media/font.woff2")).toBe("font");
  });
});

describe("chunk analysis and baseline comparison", () => {
  test("measures JS/CSS/sourcemaps and handles build manifests", () => {
    const nextDir = createTempDir();
    mkdirSync(path.join(nextDir, "static", "chunks"), { recursive: true });
    mkdirSync(path.join(nextDir, "static", "media"), { recursive: true });

    const mainChunk = "console.log('hello');".repeat(80);
    const polyfillChunk = "export const p = 1;".repeat(20);
    const cssChunk = ".card { color: inherit; display: flex; }".repeat(30);

    writeFileSync(path.join(nextDir, "BUILD_ID"), "build-test-123\n");
    writeFileSync(path.join(nextDir, "static", "chunks", "main.js"), mainChunk);
    writeFileSync(path.join(nextDir, "static", "chunks", "main.js.map"), "{}");
    writeFileSync(path.join(nextDir, "static", "chunks", "polyfills.js"), polyfillChunk);
    writeFileSync(path.join(nextDir, "static", "chunks", "app.css"), cssChunk);
    writeFileSync(path.join(nextDir, "static", "media", "inter.woff2"), "fontdata");
    writeFileSync(
      path.join(nextDir, "build-manifest.json"),
      JSON.stringify({
        rootMainFiles: ["static/chunks/main.js", "static/chunks/missing.js"],
        polyfillFiles: ["/_next/static/chunks/polyfills.js"],
      }),
    );
    writeFileSync(
      path.join(nextDir, "app-path-routes-manifest.json"),
      JSON.stringify({ "/page": "/", "/calendar/page": "/calendar" }),
    );

    const report = analyzeNextBuildDir({ nextDir, label: "fixture/.next" });

    expect(report.buildId).toBe("build-test-123");
    expect(report.totals.js.count).toBe(2);
    expect(report.totals.css.count).toBe(1);
    expect(report.totals.sourcemap.count).toBe(1);
    expect(report.totals.font.count).toBe(1);
    expect(report.totals.clientBundle.count).toBe(3);
    expect(report.totals.js.gzipBytes).toBeGreaterThan(0);
    expect(report.totals.js.brotliBytes).toBeGreaterThan(0);
    expect(report.manifests.rootMainFiles?.matchedFiles).toBe(1);
    expect(report.manifests.rootMainFiles?.missingFiles).toEqual([
      "static/chunks/missing.js",
    ]);
    expect(report.manifests.polyfillFiles?.matchedFiles).toBe(1);
    expect(report.manifests.appPathRoutesCount).toBe(2);

    const markdown = formatChunkReportMarkdown(report);
    expect(markdown).toContain("Relatório de Chunks");
    expect(markdown).toContain("static/chunks/main.js");
  });

  test("handles missing or malformed manifests gracefully and diffs reports", () => {
    const baseDir = createTempDir();
    mkdirSync(path.join(baseDir, "static", "chunks"), { recursive: true });
    writeFileSync(path.join(baseDir, "static", "chunks", "shared.js"), "a".repeat(200));
    writeFileSync(path.join(baseDir, "static", "chunks", "old.js"), "b".repeat(120));
    writeFileSync(path.join(baseDir, "build-manifest.json"), "{invalid json");

    const baseline = analyzeNextBuildDir({ nextDir: baseDir, label: "base" });
    expect(baseline.manifests.buildManifestPresent).toBe(false);
    expect(baseline.manifests.warnings.length).toBe(1);

    const nextDir = createTempDir();
    mkdirSync(path.join(nextDir, "static", "chunks"), { recursive: true });
    writeFileSync(
      path.join(nextDir, "static", "chunks", "shared.js"),
      "a1b2c3d4e5f6g7h8".repeat(80),
    );
    writeFileSync(path.join(nextDir, "static", "chunks", "new.js"), "c".repeat(150));

    const current = analyzeNextBuildDir({
      nextDir,
      label: "curr",
      includeBrotli: false,
    });
    expect(current.totals.js.brotliBytes).toBeNull();

    const diff = compareChunkReports(baseline, current);
    expect(diff.added.map((item) => item.path)).toEqual(["static/chunks/new.js"]);
    expect(diff.removed.map((item) => item.path)).toEqual(["static/chunks/old.js"]);
    expect(diff.grown.map((item) => item.path)).toEqual(["static/chunks/shared.js"]);
    expect(diff.totalsDelta.jsBrotliBytes).toBeNull();

    const markdown = formatChunkReportMarkdown(current, diff);
    expect(markdown).toContain("Comparação com Baseline");
    expect(markdown).toContain("static/chunks/new.js");
  });

  test("formats route report markdown with skipped authenticated routes notice", () => {
    const report: RouteReport = {
      schemaVersion: 1,
      generatedAt: "2026-12-19T00:00:00.000Z",
      baseUrl: "http://127.0.0.1:3100",
      remoteAllowed: false,
      authMode: "none",
      waitUntil: "load",
      warmupRuns: 1,
      measuredRuns: 3,
      viewport: { width: 1280, height: 800 },
      skippedAuthenticatedRoutes: ["/calendar"],
      routes: [
        {
          route: "/login",
          group: "public",
          samples: [],
          summary: {
            wallMs: summarizeNumbers([120, 140, 160]),
            ttfbMs: summarizeNumbers([30, 35, 40]),
            domContentLoadedMs: summarizeNumbers([80, 90, 100]),
            loadEventMs: summarizeNumbers([110, 125, 140]),
            fcpMs: summarizeNumbers([90, 95, 105]),
            lcpMs: summarizeNumbers([100, 110, 120]),
            jsTransferBytes: summarizeNumbers([50_000, 50_000, 50_000]),
            jsDecodedBytes: summarizeNumbers([150_000, 150_000, 150_000]),
            cssTransferBytes: summarizeNumbers([10_000, 10_000, 10_000]),
            totalTransferBytes: summarizeNumbers([80_000, 80_000, 80_000]),
            redirectedToLoginRuns: 0,
            pageErrorsTotal: 0,
            consoleErrorsTotal: 0,
          },
        },
      ],
    };

    const markdown = formatRouteReportMarkdown(report);
    expect(markdown).toContain("`/login`");
    expect(markdown).toContain("140.0 ms");
    expect(markdown).toContain("`/calendar`");
  });
});
