import { DEFAULT_BASE_URL, printHelp, parseViewport, parseRoutesFlag } from "./route-options.ts";
import { formatRouteReportMarkdown } from "./reports.ts";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import {
  assertAllowedBaseUrl,
  parseFlagValue,
  parsePositiveInt,
  redactRouteForReport,
  summarizeNumbers,
  summarizeOptionalNumbers,
  validateRoutePath,
  type RouteMeasurement,
  type RouteReport,
  type RouteRunSample,
} from "./metrics.ts";

const DEFAULT_PUBLIC_ROUTES = ["/login", "/signup", "/brand"] as const;
const DEFAULT_AUTH_ROUTES = [
  "/",
  "/calendar",
  "/schedules",
  "/songs",
  "/settings",
] as const;

type WaitUntilMode = "load" | "domcontentloaded" | "networkidle";

interface BrowserTimingPayload {
  ttfbMs: number | null;
  domContentLoadedMs: number | null;
  loadEventMs: number | null;
  fcpMs: number | null;
  lcpMs: number | null;
  resourceCount: number;
  jsResourceCount: number;
  jsTransferBytes: number;
  jsDecodedBytes: number;
  cssTransferBytes: number;
  totalTransferBytes: number;
}

interface PlaywrightPageLike {
  on(event: "pageerror", listener: (error: Error) => void): void;
  on(event: "console", listener: (msg: { type(): string }) => void): void;
  goto(url: string, options?: { waitUntil?: WaitUntilMode; timeout?: number }): Promise<{ status(): number } | null>;
  waitForTimeout(timeout: number): Promise<void>;
  waitForURL(predicate: (url: URL) => boolean, options?: { timeout?: number }): Promise<void>;
  url(): string;
  evaluate<T>(fn: () => T | Promise<T>): Promise<T>;
  getByLabel(text: string): { fill(value: string): Promise<void> };
  locator(selector: string): { fill(value: string): Promise<void> };
  getByRole(role: string, options: { name: string; exact?: boolean }): { click(): Promise<void> };
  close(): Promise<void>;
}

interface PlaywrightContextLike {
  newPage(): Promise<PlaywrightPageLike>;
  storageState(): Promise<unknown>;
  close(): Promise<void>;
}

interface PlaywrightBrowserLike {
  newContext(options?: {
    viewport?: { width: number; height: number };
    storageState?: string | unknown;
  }): Promise<PlaywrightContextLike>;
  close(): Promise<void>;
}

interface PlaywrightModuleLike {
  chromium: {
    launch(options?: { headless?: boolean; channel?: string }): Promise<PlaywrightBrowserLike>;
  };
}

function loadPlaywright(): PlaywrightModuleLike {
  const appPkg = path.resolve(process.cwd(), "apps/app/package.json");
  const req = createRequire(existsSync(appPkg) ? appPkg : import.meta.url);
  return req("@playwright/test") as PlaywrightModuleLike;
}

async function launchBrowser(
  pw: PlaywrightModuleLike,
  requestedChannel: string | undefined,
) {
  const channel = requestedChannel ?? (process.env.CI ? undefined : "chrome");
  try {
    return await pw.chromium.launch({ headless: true, channel });
  } catch (error) {
    if (channel) {
      return await pw.chromium.launch({ headless: true });
    }
    throw error;
  }
}

async function probeHealth(baseUrl: URL): Promise<void> {
  const healthUrl = new URL("/api/health", baseUrl).toString();
  let response: Response;
  try {
    response = await fetch(healthUrl, { signal: AbortSignal.timeout(5_000) });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Local server is not reachable at ${healthUrl} (${message}). Start it first (e.g. "bun --filter @openministry/app start -- -p 3100").`,
    );
  }
  if (!response.ok) {
    throw new Error(`Health check failed at ${healthUrl} with HTTP ${response.status}.`);
  }
}

async function collectBrowserTimings(page: PlaywrightPageLike): Promise<BrowserTimingPayload> {
  return await page.evaluate(async () => {
    const nav = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;

    const paints = performance.getEntriesByType("paint");
    const fcpEntry = paints.find((entry) => entry.name === "first-contentful-paint");

    let lcpMs: number | null = null;
    try {
      lcpMs = await new Promise<number | null>((resolve) => {
        let last: number | null = null;
        const observer = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const entry = entries[entries.length - 1];
          if (entry) last = entry.startTime;
        });
        observer.observe({ type: "largest-contentful-paint", buffered: true });
        setTimeout(() => {
          observer.disconnect();
          resolve(last);
        }, 250);
      });
    } catch {
      lcpMs = null;
    }

    const resources = performance.getEntriesByType(
      "resource",
    ) as PerformanceResourceTiming[];
    let jsResourceCount = 0;
    let jsTransferBytes = 0;
    let jsDecodedBytes = 0;
    let cssTransferBytes = 0;
    let totalTransferBytes = nav?.transferSize ?? 0;

    for (const resource of resources) {
      const transfer = resource.transferSize ?? 0;
      const decoded = resource.decodedBodySize ?? 0;
      totalTransferBytes += transfer;

      const pathname = (() => {
        try {
          return new URL(resource.name).pathname.toLowerCase();
        } catch {
          return resource.name.toLowerCase();
        }
      })();

      if (resource.initiatorType === "script" || pathname.endsWith(".js") || pathname.endsWith(".mjs")) {
        jsResourceCount += 1;
        jsTransferBytes += transfer;
        jsDecodedBytes += decoded;
      } else if (resource.initiatorType === "link" && pathname.endsWith(".css")) {
        cssTransferBytes += transfer;
      }
    }

    return {
      ttfbMs: nav ? Math.max(0, nav.responseStart - nav.requestStart) : null,
      domContentLoadedMs:
        nav && nav.domContentLoadedEventEnd > 0 ? nav.domContentLoadedEventEnd : null,
      loadEventMs: nav && nav.loadEventEnd > 0 ? nav.loadEventEnd : null,
      fcpMs: fcpEntry ? fcpEntry.startTime : null,
      lcpMs,
      resourceCount: resources.length,
      jsResourceCount,
      jsTransferBytes,
      jsDecodedBytes,
      cssTransferBytes,
      totalTransferBytes,
    };
  });
}

async function measureSingleRun(
  browser: PlaywrightBrowserLike,
  viewport: { width: number; height: number },
  storageState: string | unknown | undefined,
  baseUrl: URL,
  route: string,
  runIndex: number,
  waitUntil: WaitUntilMode,
  timeoutMs: number,
): Promise<RouteRunSample> {
  const context = await browser.newContext({ viewport, storageState });
  const page = await context.newPage();
  let pageErrorsCount = 0;
  let consoleErrorsCount = 0;

  page.on("pageerror", () => {
    pageErrorsCount += 1;
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrorsCount += 1;
  });

  try {
    const targetUrl = new URL(route, baseUrl).toString();
    const startedAt = performance.now();
    const response = await page.goto(targetUrl, { waitUntil, timeout: timeoutMs });
    if (waitUntil !== "networkidle") {
      await page.waitForTimeout(200);
    }
    const wallMs = performance.now() - startedAt;

    const timings = await collectBrowserTimings(page);
    const finalParsed = new URL(page.url());
    const finalPath = redactRouteForReport(`${finalParsed.pathname}${finalParsed.search}`);
    const redirectedToLogin =
      !new URL(route, baseUrl).pathname.startsWith("/login") &&
      finalParsed.pathname.startsWith("/login");

    return {
      run: runIndex,
      status: response ? response.status() : null,
      finalPath,
      redirectedToLogin,
      wallMs,
      ...timings,
      pageErrorsCount,
      consoleErrorsCount,
    };
  } finally {
    await page.close();
    await context.close();
  }
}

async function authenticateWithCredentials(
  context: PlaywrightContextLike,
  baseUrl: URL,
  email: string,
  password: string,
  timeoutMs: number,
): Promise<void> {
  const page = await context.newPage();
  try {
    await page.goto(new URL("/login", baseUrl).toString(), {
      waitUntil: "domcontentloaded",
      timeout: timeoutMs,
    });
    await page.getByLabel("Email ou nome de usuário").fill(email);
    await page.locator("#password").fill(password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
      timeout: Math.min(timeoutMs, 20_000),
    });
  } finally {
    await page.close();
  }
}

function summarizeRoute(
  route: string,
  group: "public" | "authenticated",
  samples: RouteRunSample[],
): RouteMeasurement {
  return {
    route: redactRouteForReport(route),
    group,
    samples,
    summary: {
      wallMs: summarizeNumbers(samples.map((s) => s.wallMs)),
      ttfbMs: summarizeOptionalNumbers(samples.map((s) => s.ttfbMs)),
      domContentLoadedMs: summarizeOptionalNumbers(samples.map((s) => s.domContentLoadedMs)),
      loadEventMs: summarizeOptionalNumbers(samples.map((s) => s.loadEventMs)),
      fcpMs: summarizeOptionalNumbers(samples.map((s) => s.fcpMs)),
      lcpMs: summarizeOptionalNumbers(samples.map((s) => s.lcpMs)),
      jsTransferBytes: summarizeNumbers(samples.map((s) => s.jsTransferBytes)),
      jsDecodedBytes: summarizeNumbers(samples.map((s) => s.jsDecodedBytes)),
      cssTransferBytes: summarizeNumbers(samples.map((s) => s.cssTransferBytes)),
      totalTransferBytes: summarizeNumbers(samples.map((s) => s.totalTransferBytes)),
      redirectedToLoginRuns: samples.filter((s) => s.redirectedToLogin).length,
      pageErrorsTotal: samples.reduce((acc, s) => acc + s.pageErrorsCount, 0),
      consoleErrorsTotal: samples.reduce((acc, s) => acc + s.consoleErrorsCount, 0),
    },
  };
}

function ensureParentDir(filePath: string): void {
  mkdirSync(path.dirname(path.resolve(filePath)), { recursive: true });
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    printHelp();
    return;
  }

  const allowRemote =
    args.includes("--allow-remote") || process.env.PERF_ALLOW_REMOTE === "1";
  const rawBaseUrl =
    parseFlagValue(args, "--base-url") ??
    process.env.PLAYWRIGHT_BASE_URL ??
    DEFAULT_BASE_URL;
  const baseUrl = assertAllowedBaseUrl(rawBaseUrl, allowRemote);

  const measuredRuns = parsePositiveInt(parseFlagValue(args, "--runs"), 3, "--runs");
  const warmupRuns = parsePositiveInt(
    parseFlagValue(args, "--warmup"),
    1,
    "--warmup",
    true,
  );
  const timeoutMs = parsePositiveInt(
    parseFlagValue(args, "--timeout-ms"),
    30_000,
    "--timeout-ms",
  );
  const waitUntil = (parseFlagValue(args, "--wait-until") ?? "load") as WaitUntilMode;
  if (!["load", "domcontentloaded", "networkidle"].includes(waitUntil)) {
    throw new Error(
      `Invalid --wait-until "${waitUntil}". Expected load, domcontentloaded, or networkidle.`,
    );
  }

  const format = parseFlagValue(args, "--format") ?? "markdown";
  if (format !== "markdown" && format !== "json") {
    throw new Error(`Invalid --format "${format}". Expected "markdown" or "json".`);
  }

  const viewport = parseViewport(parseFlagValue(args, "--viewport"));
  const channel = parseFlagValue(args, "--channel");
  const outPath = parseFlagValue(args, "--out");
  const markdownOutPath = parseFlagValue(args, "--markdown-out");
  const requireAuth = args.includes("--require-auth");
  const skipHealthCheck = args.includes("--skip-health-check");

  const storageStatePath = process.env.PERF_STORAGE_STATE?.trim() || undefined;
  const email = process.env.E2E_USER_EMAIL?.trim() || undefined;
  const password = process.env.E2E_USER_PASSWORD || undefined;

  let authMode: RouteReport["authMode"] = "none";
  if (storageStatePath) {
    if (!existsSync(storageStatePath)) {
      throw new Error(`PERF_STORAGE_STATE file not found: "${storageStatePath}".`);
    }
    authMode = "storage-state";
  } else if (email && password) {
    authMode = "credentials";
  } else if (requireAuth) {
    throw new Error(
      "--require-auth was set, but neither PERF_STORAGE_STATE nor E2E_USER_EMAIL/E2E_USER_PASSWORD are configured.",
    );
  }

  const customRoutes = parseRoutesFlag(parseFlagValue(args, "--routes"));
  const isPublicRoute = (route: string) =>
    (DEFAULT_PUBLIC_ROUTES as readonly string[]).includes(
      new URL(route, "http://127.0.0.1").pathname,
    );
  const publicRoutes = customRoutes
    ? customRoutes.filter(isPublicRoute)
    : [...DEFAULT_PUBLIC_ROUTES];
  const authRoutes = customRoutes
    ? customRoutes.filter((route) => !isPublicRoute(route))
    : [...DEFAULT_AUTH_ROUTES];

  if (!skipHealthCheck) {
    await probeHealth(baseUrl);
  }

  const pw = loadPlaywright();
  const browser = await launchBrowser(pw, channel);
  const results: RouteMeasurement[] = [];
  const skippedAuthenticatedRoutes: string[] = [];

  try {
    for (const route of publicRoutes) {
      for (let w = 0; w < warmupRuns; w += 1) {
        await measureSingleRun(browser, viewport, undefined, baseUrl, route, 0, waitUntil, timeoutMs);
      }
      const samples: RouteRunSample[] = [];
      for (let r = 1; r <= measuredRuns; r += 1) {
        samples.push(
          await measureSingleRun(browser, viewport, undefined, baseUrl, route, r, waitUntil, timeoutMs),
        );
      }
      results.push(summarizeRoute(route, "public", samples));
    }

    if (authRoutes.length > 0) {
      if (authMode === "none") {
        skippedAuthenticatedRoutes.push(...authRoutes.map(redactRouteForReport));
      } else {
        let authStorageState: string | unknown | undefined = storageStatePath;
        if (authMode === "credentials") {
          const loginContext = await browser.newContext({ viewport });
          try {
            await authenticateWithCredentials(
              loginContext,
              baseUrl,
              email!,
              password!,
              timeoutMs,
            );
            // Keep session state strictly in memory — never persist cookies to disk.
            authStorageState = await loginContext.storageState();
          } finally {
            await loginContext.close();
          }
        }

        for (const route of authRoutes) {
          for (let w = 0; w < warmupRuns; w += 1) {
            await measureSingleRun(browser, viewport, authStorageState, baseUrl, route, 0, waitUntil, timeoutMs);
          }
          const samples: RouteRunSample[] = [];
          for (let r = 1; r <= measuredRuns; r += 1) {
            samples.push(
              await measureSingleRun(browser, viewport, authStorageState, baseUrl, route, r, waitUntil, timeoutMs),
            );
          }
          results.push(summarizeRoute(route, "authenticated", samples));
        }
      }
    }
  } finally {
    await browser.close();
  }

  const report: RouteReport = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    baseUrl: baseUrl.origin,
    remoteAllowed: allowRemote,
    authMode,
    waitUntil,
    warmupRuns,
    measuredRuns,
    viewport,
    skippedAuthenticatedRoutes,
    routes: results,
  };

  if (outPath) {
    ensureParentDir(outPath);
    writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  }

  const markdown = formatRouteReportMarkdown(report);
  if (markdownOutPath) {
    ensureParentDir(markdownOutPath);
    writeFileSync(markdownOutPath, markdown, "utf8");
  }

  if (format === "json") {
    console.log(JSON.stringify(report, null, 2));
  } else {
    process.stdout.write(markdown);
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[measure-routes] ${message}`);
  process.exit(1);
});
