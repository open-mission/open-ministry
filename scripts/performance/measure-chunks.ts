import { formatChunkReportMarkdown } from "./reports.ts";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { analyzeNextBuildDir } from "./chunk-analysis.ts";
import {
  compareChunkReports,
  parseFlagValue,
  parsePositiveInt,
  type ChunkReport,
} from "./metrics.ts";

function printHelp(): void {
  console.log(`Usage: bun scripts/performance/measure-chunks.ts [options]

Options:
  --next-dir <path>      Next.js build output directory (default: apps/app/.next)
  --baseline <file>      Compare against a previous JSON report
  --out <file>           Write JSON report to a file
  --markdown-out <file>  Write Markdown summary to a file
  --format <fmt>         Output format: markdown | json (default: markdown)
  --top <n>              Number of largest JS/CSS entries to display (default: 15)
  --no-brotli            Skip Brotli compression calculation for faster runs
  --help                 Show this help message
`);
}

function readBaseline(filePath: string): ChunkReport {
  const resolved = path.resolve(filePath);
  const parsed = JSON.parse(readFileSync(resolved, "utf8")) as Partial<ChunkReport>;
  if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.assets) || !parsed.totals) {
    throw new Error(`Invalid baseline report format in "${filePath}".`);
  }
  return parsed as ChunkReport;
}

function ensureParentDir(filePath: string): void {
  mkdirSync(path.dirname(path.resolve(filePath)), { recursive: true });
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    printHelp();
    return;
  }

  const nextDir = parseFlagValue(args, "--next-dir") ?? "apps/app/.next";
  const baselinePath = parseFlagValue(args, "--baseline");
  const outPath = parseFlagValue(args, "--out");
  const markdownOutPath = parseFlagValue(args, "--markdown-out");
  const format = parseFlagValue(args, "--format") ?? "markdown";
  const top = parsePositiveInt(parseFlagValue(args, "--top"), 15, "--top");
  const includeBrotli = !args.includes("--no-brotli");

  if (format !== "markdown" && format !== "json") {
    throw new Error(`Invalid --format "${format}". Expected "markdown" or "json".`);
  }

  const report = analyzeNextBuildDir({
    nextDir,
    top,
    includeBrotli,
  });

  const comparison = baselinePath
    ? compareChunkReports(readBaseline(baselinePath), report, top)
    : undefined;

  if (outPath) {
    ensureParentDir(outPath);
    writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  }

  const markdown = formatChunkReportMarkdown(report, comparison);
  if (markdownOutPath) {
    ensureParentDir(markdownOutPath);
    writeFileSync(markdownOutPath, markdown, "utf8");
  }

  if (format === "json") {
    console.log(JSON.stringify(comparison ? { report, comparison } : report, null, 2));
  } else {
    process.stdout.write(markdown);
  }
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[measure-chunks] ${message}`);
  process.exit(1);
}
