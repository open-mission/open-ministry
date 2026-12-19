import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { brotliCompressSync, constants as zlibConstants, gzipSync } from "node:zlib";

import {
  classifyAsset,
  normalizeManifestAssetPath,
  normalizePosixPath,
  sumAssets,
  type ChunkReport,
  type ManifestGroupSummary,
  type MeasuredAsset,
} from "./metrics.ts";

export interface AnalyzeBuildOptions {
  nextDir: string;
  label?: string;
  top?: number;
  includeBrotli?: boolean;
  brotliQuality?: number;
}

function collectFiles(directory: string): string[] {
  if (!existsSync(directory)) return [];
  const results: string[] = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(entryPath));
    } else if (entry.isFile()) {
      results.push(entryPath);
    }
  }

  return results;
}

function readJsonFile(
  filePath: string,
  warnings: string[],
): Record<string, unknown> | null {
  if (!existsSync(filePath)) return null;
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, "utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    warnings.push(`Manifest ${path.basename(filePath)} has unexpected shape (expected JSON object).`);
    return null;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    warnings.push(`Failed to parse ${path.basename(filePath)}: ${message}`);
    return null;
  }
}

function summarizeManifestGroup(
  rawEntries: unknown,
  assetByPath: ReadonlyMap<string, MeasuredAsset>,
): ManifestGroupSummary | null {
  if (!Array.isArray(rawEntries)) return null;

  const uniquePaths = [
    ...new Set(
      rawEntries
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map(normalizeManifestAssetPath),
    ),
  ];

  const matched: MeasuredAsset[] = [];
  const missingFiles: string[] = [];

  for (const relPath of uniquePaths) {
    const asset = assetByPath.get(relPath);
    if (asset) {
      matched.push(asset);
    } else {
      missingFiles.push(relPath);
    }
  }

  const totals = sumAssets(matched);
  return {
    declaredFiles: uniquePaths.length,
    matchedFiles: matched.length,
    rawBytes: totals.rawBytes,
    gzipBytes: totals.gzipBytes,
    brotliBytes: totals.brotliBytes,
    missingFiles,
  };
}

export function analyzeNextBuildDir(options: AnalyzeBuildOptions): ChunkReport {
  const resolvedNextDir = path.resolve(options.nextDir);
  const staticDir = path.join(resolvedNextDir, "static");

  if (!existsSync(resolvedNextDir)) {
    throw new Error(
      `Next build directory not found: "${resolvedNextDir}". Run "bun --filter @openministry/app build" first.`,
    );
  }

  if (!existsSync(staticDir)) {
    throw new Error(
      `Static assets directory not found: "${staticDir}". Ensure a production "next build" completed.`,
    );
  }

  const includeBrotli = options.includeBrotli ?? true;
  const brotliQuality = includeBrotli ? (options.brotliQuality ?? 6) : null;
  const topCount = options.top ?? 15;

  const files = collectFiles(staticDir);
  const assets: MeasuredAsset[] = files.map((filePath) => {
    const buffer = readFileSync(filePath);
    const relPath = normalizePosixPath(path.relative(resolvedNextDir, filePath));
    const kind = classifyAsset(relPath);
    const gzipBytes = gzipSync(buffer, { level: 9 }).length;
    const brotliBytes =
      brotliQuality !== null
        ? brotliCompressSync(buffer, {
            params: { [zlibConstants.BROTLI_PARAM_QUALITY]: brotliQuality },
          }).length
        : null;

    return {
      path: relPath,
      kind,
      rawBytes: buffer.length,
      gzipBytes,
      brotliBytes,
    };
  });

  assets.sort((a, b) => b.gzipBytes - a.gzipBytes || a.path.localeCompare(b.path));

  const assetByPath = new Map(assets.map((asset) => [asset.path, asset]));
  const byKind = (kind: MeasuredAsset["kind"]) =>
    assets.filter((asset) => asset.kind === kind);

  const jsAssets = byKind("js");
  const cssAssets = byKind("css");

  const warnings: string[] = [];
  const buildManifest = readJsonFile(
    path.join(resolvedNextDir, "build-manifest.json"),
    warnings,
  );
  const appPathRoutesManifest = readJsonFile(
    path.join(resolvedNextDir, "app-path-routes-manifest.json"),
    warnings,
  );

  const buildIdPath = path.join(resolvedNextDir, "BUILD_ID");
  const buildId = existsSync(buildIdPath)
    ? readFileSync(buildIdPath, "utf8").trim() || null
    : null;

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    nextDir: options.label ?? normalizePosixPath(path.relative(process.cwd(), resolvedNextDir) || "."),
    brotliQuality,
    buildId,
    totals: {
      js: sumAssets(jsAssets),
      css: sumAssets(cssAssets),
      font: sumAssets(byKind("font")),
      image: sumAssets(byKind("image")),
      sourcemap: sumAssets(byKind("sourcemap")),
      other: sumAssets(byKind("other")),
      clientBundle: sumAssets([...jsAssets, ...cssAssets]),
    },
    manifests: {
      buildManifestPresent: buildManifest !== null,
      rootMainFiles: buildManifest
        ? summarizeManifestGroup(buildManifest.rootMainFiles, assetByPath)
        : null,
      polyfillFiles: buildManifest
        ? summarizeManifestGroup(buildManifest.polyfillFiles, assetByPath)
        : null,
      appPathRoutesCount: appPathRoutesManifest
        ? Object.keys(appPathRoutesManifest).length
        : null,
      warnings,
    },
    topJsChunks: jsAssets.slice(0, topCount),
    topCssAssets: cssAssets.slice(0, topCount),
    assets,
  };
}
