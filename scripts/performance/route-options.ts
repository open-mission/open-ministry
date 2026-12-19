import { validateRoutePath } from "./metrics.ts";

export const DEFAULT_BASE_URL = "http://127.0.0.1:3100";

export function printHelp(): void {
  console.log(`Usage: bun scripts/performance/measure-routes.ts [options]

Options:
  --base-url <url>       Target server URL (default: PLAYWRIGHT_BASE_URL or ${DEFAULT_BASE_URL})
  --allow-remote         Allow non-loopback target URLs (disabled by default for safety)
  --routes <list>        Comma-separated relative route paths to measure
  --runs <n>             Measured runs per route (default: 3)
  --warmup <n>           Warm-up runs per route (default: 1)
  --wait-until <mode>    load | domcontentloaded | networkidle (default: load)
  --timeout-ms <ms>      Per-navigation timeout in ms (default: 30000)
  --viewport <WxH>       Viewport size (default: 1280x800)
  --channel <name>       Browser channel (default: chrome outside CI, bundled Chromium in CI)
  --require-auth         Fail if neither credentials nor PERF_STORAGE_STATE are provided
  --skip-health-check    Skip initial GET /api/health probe
  --out <file>           Write JSON report to a file
  --markdown-out <file>  Write Markdown summary to a file
  --format <fmt>         Output format: markdown | json (default: markdown)
  --help                 Show this help message

Auth environment variables (never pass secrets as CLI flags):
  E2E_USER_EMAIL         Test account email or username
  E2E_USER_PASSWORD      Test account password
  PERF_STORAGE_STATE     Path to an existing Playwright storageState JSON file
`);
}

export function parseViewport(raw: string | undefined): { width: number; height: number } {
  if (!raw) return { width: 1280, height: 800 };
  const match = /^(\d+)x(\d+)$/.exec(raw.trim());
  if (!match) {
    throw new Error(`Invalid --viewport "${raw}". Expected format WxH (e.g. 1280x800).`);
  }
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (width < 200 || height < 200) {
    throw new Error(`Viewport dimensions must be >= 200x200. Received "${raw}".`);
  }
  return { width, height };
}

export function parseRoutesFlag(raw: string | undefined): string[] | null {
  if (!raw) return null;
  const routes = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map(validateRoutePath);
  return [...new Set(routes)];
}
