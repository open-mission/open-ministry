export type AssetKind = "js" | "css" | "font" | "image" | "sourcemap" | "other";

export interface MeasuredAsset {
  path: string;
  kind: AssetKind;
  rawBytes: number;
  gzipBytes: number;
  brotliBytes: number | null;
}

export interface AssetTotals {
  count: number;
  rawBytes: number;
  gzipBytes: number;
  brotliBytes: number | null;
}

export interface ManifestGroupSummary {
  declaredFiles: number;
  matchedFiles: number;
  rawBytes: number;
  gzipBytes: number;
  brotliBytes: number | null;
  missingFiles: string[];
}

export interface ChunkReport {
  schemaVersion: 1;
  generatedAt: string;
  nextDir: string;
  brotliQuality: number | null;
  buildId: string | null;
  totals: {
    js: AssetTotals;
    css: AssetTotals;
    font: AssetTotals;
    image: AssetTotals;
    sourcemap: AssetTotals;
    other: AssetTotals;
    clientBundle: AssetTotals;
  };
  manifests: {
    buildManifestPresent: boolean;
    rootMainFiles: ManifestGroupSummary | null;
    polyfillFiles: ManifestGroupSummary | null;
    appPathRoutesCount: number | null;
    warnings: string[];
  };
  topJsChunks: MeasuredAsset[];
  topCssAssets: MeasuredAsset[];
  assets: MeasuredAsset[];
}

export interface AssetDelta {
  path: string;
  kind: AssetKind;
  baselineRawBytes: number;
  currentRawBytes: number;
  rawDeltaBytes: number;
  baselineGzipBytes: number;
  currentGzipBytes: number;
  gzipDeltaBytes: number;
}

export interface ChunkComparison {
  baselineGeneratedAt: string;
  currentGeneratedAt: string;
  totalsDelta: {
    jsRawBytes: number;
    jsGzipBytes: number;
    jsBrotliBytes: number | null;
    jsCount: number;
    cssRawBytes: number;
    cssGzipBytes: number;
    cssBrotliBytes: number | null;
    cssCount: number;
    clientBundleRawBytes: number;
    clientBundleGzipBytes: number;
    clientBundleBrotliBytes: number | null;
  };
  added: MeasuredAsset[];
  removed: MeasuredAsset[];
  grown: AssetDelta[];
  shrunk: AssetDelta[];
}

export interface NumericSummary {
  count: number;
  min: number;
  median: number;
  max: number;
  mean: number;
}

export interface RouteRunSample {
  run: number;
  status: number | null;
  finalPath: string;
  redirectedToLogin: boolean;
  wallMs: number;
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
  pageErrorsCount: number;
  consoleErrorsCount: number;
}

export interface RouteMeasurement {
  route: string;
  group: "public" | "authenticated";
  samples: RouteRunSample[];
  summary: {
    wallMs: NumericSummary;
    ttfbMs: NumericSummary | null;
    domContentLoadedMs: NumericSummary | null;
    loadEventMs: NumericSummary | null;
    fcpMs: NumericSummary | null;
    lcpMs: NumericSummary | null;
    jsTransferBytes: NumericSummary;
    jsDecodedBytes: NumericSummary;
    cssTransferBytes: NumericSummary;
    totalTransferBytes: NumericSummary;
    redirectedToLoginRuns: number;
    pageErrorsTotal: number;
    consoleErrorsTotal: number;
  };
}

export interface RouteReport {
  schemaVersion: 1;
  generatedAt: string;
  baseUrl: string;
  remoteAllowed: boolean;
  authMode: "none" | "credentials" | "storage-state";
  waitUntil: "load" | "domcontentloaded" | "networkidle";
  warmupRuns: number;
  measuredRuns: number;
  viewport: { width: number; height: number };
  skippedAuthenticatedRoutes: string[];
  routes: RouteMeasurement[];
}

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

const SENSITIVE_QUERY_KEYS =
  /^(token|access_token|refresh_token|id_token|secret|password|passwd|key|api_key|apikey|code|session|cookie|auth|authorization|sig|signature)$/i;

export function isLoopbackUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return false;
  }

  return LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase());
}

export function assertAllowedBaseUrl(rawUrl: string, allowRemote: boolean): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid base URL: "${rawUrl}"`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(
      `Unsupported protocol "${parsed.protocol}". Only http: and https: are allowed.`,
    );
  }

  if (!allowRemote && !isLoopbackUrl(rawUrl)) {
    throw new Error(
      `Refusing to send traffic to non-loopback host "${parsed.hostname}". Use localhost/127.0.0.1/[::1] or pass --allow-remote explicitly.`,
    );
  }

  return parsed;
}

export function validateRoutePath(route: string): string {
  const trimmed = route.trim();
  if (!trimmed) {
    throw new Error("Route path must not be empty.");
  }
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    throw new Error(
      `Invalid route path "${trimmed}". Expected a relative path starting with a single "/".`,
    );
  }
  if (/[\r\n]/.test(trimmed)) {
    throw new Error(`Invalid route path "${trimmed}". Control characters are not allowed.`);
  }
  return trimmed;
}

export function redactRouteForReport(route: string): string {
  const parsed = new URL(route, "http://127.0.0.1");
  for (const key of [...parsed.searchParams.keys()]) {
    if (SENSITIVE_QUERY_KEYS.test(key)) {
      parsed.searchParams.set(key, "[REDACTED]");
    }
  }
  return `${parsed.pathname}${parsed.search}`;
}

export function classifyAsset(relPath: string): AssetKind {
  const lower = relPath.toLowerCase();
  if (lower.endsWith(".map")) return "sourcemap";
  if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) {
    return "js";
  }
  if (lower.endsWith(".css")) return "css";
  if (/\.(woff2?|ttf|otf|eot)$/.test(lower)) return "font";
  if (/\.(png|jpe?g|webp|avif|gif|svg|ico)$/.test(lower)) return "image";
  return "other";
}

export function normalizePosixPath(value: string): string {
  return value.replaceAll("\\", "/");
}

export function normalizeManifestAssetPath(entry: string): string {
  const posix = normalizePosixPath(entry.trim());
  if (posix.startsWith("/_next/")) return posix.slice("/_next/".length);
  if (posix.startsWith("_next/")) return posix.slice("_next/".length);
  if (posix.startsWith("/")) return posix.slice(1);
  return posix;
}

export function sumAssets(assets: readonly MeasuredAsset[]): AssetTotals {
  let rawBytes = 0;
  let gzipBytes = 0;
  let brotliBytes: number | null = 0;

  for (const asset of assets) {
    rawBytes += asset.rawBytes;
    gzipBytes += asset.gzipBytes;
    if (asset.brotliBytes === null) {
      brotliBytes = null;
    } else if (brotliBytes !== null) {
      brotliBytes += asset.brotliBytes;
    }
  }

  return {
    count: assets.length,
    rawBytes,
    gzipBytes,
    brotliBytes,
  };
}

export function summarizeNumbers(values: readonly number[]): NumericSummary {
  if (values.length === 0) {
    return { count: 0, min: 0, median: 0, max: 0, mean: 0 };
  }

  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1
      ? sorted[mid]!
      : (sorted[mid - 1]! + sorted[mid]!) / 2;
  const total = sorted.reduce((acc, value) => acc + value, 0);

  return {
    count: sorted.length,
    min: sorted[0]!,
    median,
    max: sorted[sorted.length - 1]!,
    mean: total / sorted.length,
  };
}

export function summarizeOptionalNumbers(
  values: readonly (number | null)[],
): NumericSummary | null {
  const present = values.filter((value): value is number => value !== null && Number.isFinite(value));
  if (present.length === 0) return null;
  return summarizeNumbers(present);
}

export function compareChunkReports(
  baseline: ChunkReport,
  current: ChunkReport,
  limit = 15,
): ChunkComparison {
  const baselineMap = new Map(baseline.assets.map((asset) => [asset.path, asset]));
  const currentMap = new Map(current.assets.map((asset) => [asset.path, asset]));

  const added: MeasuredAsset[] = [];
  const removed: MeasuredAsset[] = [];
  const grown: AssetDelta[] = [];
  const shrunk: AssetDelta[] = [];

  for (const [assetPath, curr] of currentMap) {
    const prev = baselineMap.get(assetPath);
    if (!prev) {
      if (curr.kind === "js" || curr.kind === "css") added.push(curr);
      continue;
    }

    if (curr.kind !== "js" && curr.kind !== "css") continue;
    const rawDeltaBytes = curr.rawBytes - prev.rawBytes;
    const gzipDeltaBytes = curr.gzipBytes - prev.gzipBytes;
    if (rawDeltaBytes === 0 && gzipDeltaBytes === 0) continue;

    const delta: AssetDelta = {
      path: assetPath,
      kind: curr.kind,
      baselineRawBytes: prev.rawBytes,
      currentRawBytes: curr.rawBytes,
      rawDeltaBytes,
      baselineGzipBytes: prev.gzipBytes,
      currentGzipBytes: curr.gzipBytes,
      gzipDeltaBytes,
    };

    if (gzipDeltaBytes > 0 || (gzipDeltaBytes === 0 && rawDeltaBytes > 0)) {
      grown.push(delta);
    } else {
      shrunk.push(delta);
    }
  }

  for (const [assetPath, prev] of baselineMap) {
    if (!currentMap.has(assetPath) && (prev.kind === "js" || prev.kind === "css")) {
      removed.push(prev);
    }
  }

  added.sort((a, b) => b.gzipBytes - a.gzipBytes || a.path.localeCompare(b.path));
  removed.sort((a, b) => b.gzipBytes - a.gzipBytes || a.path.localeCompare(b.path));
  grown.sort(
    (a, b) => b.gzipDeltaBytes - a.gzipDeltaBytes || a.path.localeCompare(b.path),
  );
  shrunk.sort(
    (a, b) => a.gzipDeltaBytes - b.gzipDeltaBytes || a.path.localeCompare(b.path),
  );

  const nullableDelta = (curr: number | null, prev: number | null): number | null =>
    curr !== null && prev !== null ? curr - prev : null;

  return {
    baselineGeneratedAt: baseline.generatedAt,
    currentGeneratedAt: current.generatedAt,
    totalsDelta: {
      jsRawBytes: current.totals.js.rawBytes - baseline.totals.js.rawBytes,
      jsGzipBytes: current.totals.js.gzipBytes - baseline.totals.js.gzipBytes,
      jsBrotliBytes: nullableDelta(
        current.totals.js.brotliBytes,
        baseline.totals.js.brotliBytes,
      ),
      jsCount: current.totals.js.count - baseline.totals.js.count,
      cssRawBytes: current.totals.css.rawBytes - baseline.totals.css.rawBytes,
      cssGzipBytes: current.totals.css.gzipBytes - baseline.totals.css.gzipBytes,
      cssBrotliBytes: nullableDelta(
        current.totals.css.brotliBytes,
        baseline.totals.css.brotliBytes,
      ),
      cssCount: current.totals.css.count - baseline.totals.css.count,
      clientBundleRawBytes:
        current.totals.clientBundle.rawBytes - baseline.totals.clientBundle.rawBytes,
      clientBundleGzipBytes:
        current.totals.clientBundle.gzipBytes - baseline.totals.clientBundle.gzipBytes,
      clientBundleBrotliBytes: nullableDelta(
        current.totals.clientBundle.brotliBytes,
        baseline.totals.clientBundle.brotliBytes,
      ),
    },
    added: added.slice(0, limit),
    removed: removed.slice(0, limit),
    grown: grown.slice(0, limit),
    shrunk: shrunk.slice(0, limit),
  };
}

export function parseFlagValue(args: readonly string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1) return undefined;
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Expected a value after ${flag}`);
  }
  return value;
}

export function parsePositiveInt(
  raw: string | undefined,
  fallback: number,
  flagName: string,
  allowZero = false,
): number {
  if (raw === undefined) return fallback;
  const parsed = Number(raw);
  const min = allowZero ? 0 : 1;
  if (!Number.isInteger(parsed) || parsed < min) {
    throw new Error(`${flagName} must be an integer >= ${min}. Received "${raw}".`);
  }
  return parsed;
}
