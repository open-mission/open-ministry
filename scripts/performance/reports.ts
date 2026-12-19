import type { ChunkReport, ChunkComparison, NumericSummary, RouteReport } from "./metrics.ts";

export function formatBytes(bytes: number | null): string {
  if (bytes === null) return "n/d";
  const sign = bytes < 0 ? "-" : "";
  const abs = Math.abs(bytes);
  if (abs < 1024) return `${sign}${abs} B`;
  if (abs < 1024 * 1024) return `${sign}${(abs / 1024).toFixed(1)} KiB`;
  return `${sign}${(abs / (1024 * 1024)).toFixed(2)} MiB`;
}

export function formatSignedBytes(bytes: number | null): string {
  if (bytes === null) return "n/d";
  if (bytes === 0) return "0 B";
  return bytes > 0 ? `+${formatBytes(bytes)}` : formatBytes(bytes);
}

export function formatMs(value: NumericSummary | number | null): string {
  if (value === null) return "n/d";
  const num = typeof value === "number" ? value : value.median;
  return `${num.toFixed(1)} ms`;
}

export function formatChunkReportMarkdown(
  report: ChunkReport,
  comparison?: ChunkComparison,
): string {
  const lines: string[] = [
    "# Relatório de Chunks do Build Next.js",
    "",
    `- Gerado em: \`${report.generatedAt}\``,
    `- Diretório: \`${report.nextDir}\``,
    `- Build ID: \`${report.buildId ?? "n/d"}\``,
    `- Rotas (app-path-routes-manifest): \`${report.manifests.appPathRoutesCount ?? "n/d"}\``,
    "",
    "## Totais Estáticos",
    "",
    "| Grupo | Arquivos | Raw | Gzip | Brotli |",
    "| :--- | ---: | ---: | ---: | ---: |",
    `| JS | ${report.totals.js.count} | ${formatBytes(report.totals.js.rawBytes)} | ${formatBytes(report.totals.js.gzipBytes)} | ${formatBytes(report.totals.js.brotliBytes)} |`,
    `| CSS | ${report.totals.css.count} | ${formatBytes(report.totals.css.rawBytes)} | ${formatBytes(report.totals.css.gzipBytes)} | ${formatBytes(report.totals.css.brotliBytes)} |`,
    `| Cliente (JS + CSS) | ${report.totals.clientBundle.count} | ${formatBytes(report.totals.clientBundle.rawBytes)} | ${formatBytes(report.totals.clientBundle.gzipBytes)} | ${formatBytes(report.totals.clientBundle.brotliBytes)} |`,
    `| Fontes | ${report.totals.font.count} | ${formatBytes(report.totals.font.rawBytes)} | ${formatBytes(report.totals.font.gzipBytes)} | ${formatBytes(report.totals.font.brotliBytes)} |`,
    `| Sourcemaps (fora do bundle) | ${report.totals.sourcemap.count} | ${formatBytes(report.totals.sourcemap.rawBytes)} | ${formatBytes(report.totals.sourcemap.gzipBytes)} | ${formatBytes(report.totals.sourcemap.brotliBytes)} |`,
  ];

  if (report.manifests.rootMainFiles || report.manifests.polyfillFiles) {
    lines.push("", "## Manifests de Entrada (`build-manifest.json`)", "");
    lines.push("| Grupo | Declarados | Encontrados | Raw | Gzip | Brotli |");
    lines.push("| :--- | ---: | ---: | ---: | ---: | ---: |");
    if (report.manifests.rootMainFiles) {
      const group = report.manifests.rootMainFiles;
      lines.push(
        `| rootMainFiles | ${group.declaredFiles} | ${group.matchedFiles} | ${formatBytes(group.rawBytes)} | ${formatBytes(group.gzipBytes)} | ${formatBytes(group.brotliBytes)} |`,
      );
    }
    if (report.manifests.polyfillFiles) {
      const group = report.manifests.polyfillFiles;
      lines.push(
        `| polyfillFiles | ${group.declaredFiles} | ${group.matchedFiles} | ${formatBytes(group.rawBytes)} | ${formatBytes(group.gzipBytes)} | ${formatBytes(group.brotliBytes)} |`,
      );
    }
  }

  if (report.topJsChunks.length > 0) {
    lines.push("", "## Maiores Chunks JS", "");
    lines.push("| Arquivo | Raw | Gzip | Brotli |");
    lines.push("| :--- | ---: | ---: | ---: |");
    for (const chunk of report.topJsChunks) {
      lines.push(
        `| \`${chunk.path}\` | ${formatBytes(chunk.rawBytes)} | ${formatBytes(chunk.gzipBytes)} | ${formatBytes(chunk.brotliBytes)} |`,
      );
    }
  }

  if (report.topCssAssets.length > 0) {
    lines.push("", "## Maiores Assets CSS", "");
    lines.push("| Arquivo | Raw | Gzip | Brotli |");
    lines.push("| :--- | ---: | ---: | ---: |");
    for (const asset of report.topCssAssets) {
      lines.push(
        `| \`${asset.path}\` | ${formatBytes(asset.rawBytes)} | ${formatBytes(asset.gzipBytes)} | ${formatBytes(asset.brotliBytes)} |`,
      );
    }
  }

  if (comparison) {
    lines.push("", "## Comparação com Baseline", "");
    lines.push(`- Baseline: \`${comparison.baselineGeneratedAt}\``);
    lines.push(
      `- JS: ${comparison.totalsDelta.jsCount >= 0 ? "+" : ""}${comparison.totalsDelta.jsCount} arquivo(s), Raw ${formatSignedBytes(comparison.totalsDelta.jsRawBytes)}, Gzip ${formatSignedBytes(comparison.totalsDelta.jsGzipBytes)}, Brotli ${formatSignedBytes(comparison.totalsDelta.jsBrotliBytes)}`,
    );
    lines.push(
      `- CSS: ${comparison.totalsDelta.cssCount >= 0 ? "+" : ""}${comparison.totalsDelta.cssCount} arquivo(s), Raw ${formatSignedBytes(comparison.totalsDelta.cssRawBytes)}, Gzip ${formatSignedBytes(comparison.totalsDelta.cssGzipBytes)}, Brotli ${formatSignedBytes(comparison.totalsDelta.cssBrotliBytes)}`,
    );
    lines.push(
      `- Total cliente (JS + CSS): Raw ${formatSignedBytes(comparison.totalsDelta.clientBundleRawBytes)}, Gzip ${formatSignedBytes(comparison.totalsDelta.clientBundleGzipBytes)}, Brotli ${formatSignedBytes(comparison.totalsDelta.clientBundleBrotliBytes)}`,
    );
    if (comparison.added.length > 0) {
      lines.push(`- Novos (top ${comparison.added.length}): ${comparison.added.map((a) => `\`${a.path}\` (${formatBytes(a.gzipBytes)} gzip)`).join(", ")}`);
    }
    if (comparison.removed.length > 0) {
      lines.push(`- Removidos (top ${comparison.removed.length}): ${comparison.removed.map((a) => `\`${a.path}\` (${formatBytes(a.gzipBytes)} gzip)`).join(", ")}`);
    }
    if (comparison.grown.length > 0) {
      lines.push(`- Cresceram (top ${comparison.grown.length}): ${comparison.grown.map((a) => `\`${a.path}\` (${formatSignedBytes(a.gzipDeltaBytes)} gzip)`).join(", ")}`);
    }
    if (comparison.shrunk.length > 0) {
      lines.push(`- Reduziram (top ${comparison.shrunk.length}): ${comparison.shrunk.map((a) => `\`${a.path}\` (${formatSignedBytes(a.gzipDeltaBytes)} gzip)`).join(", ")}`);
    }
  }

  if (report.manifests.warnings.length > 0) {
    lines.push("", "## Avisos", "");
    for (const warning of report.manifests.warnings) {
      lines.push(`- ${warning}`);
    }
  }

  return `${lines.join("\n")}\n`;
}

export function formatRouteReportMarkdown(report: RouteReport): string {
  const lines: string[] = [
    "# Relatório de Tempos de Rotas (Playwright)",
    "",
    `- Gerado em: \`${report.generatedAt}\``,
    `- Base URL: \`${report.baseUrl}\``,
    `- Autenticação: \`${report.authMode}\``,
    `- Espera: \`${report.waitUntil}\` (warm-up: ${report.warmupRuns}, medições: ${report.measuredRuns})`,
    `- Viewport: \`${report.viewport.width}x${report.viewport.height}\``,
    "",
    "| Rota | Grupo | Wall (p50) | TTFB (p50) | FCP (p50) | LCP (p50) | JS transfer (p50) | Erros |",
    "| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |",
  ];

  for (const entry of report.routes) {
    const errors = entry.summary.pageErrorsTotal + entry.summary.consoleErrorsTotal;
    const redirectNote =
      entry.summary.redirectedToLoginRuns > 0 ? " (redirect /login)" : "";
    lines.push(
      `| \`${entry.route}\`${redirectNote} | ${entry.group} | ${formatMs(entry.summary.wallMs)} | ${formatMs(entry.summary.ttfbMs)} | ${formatMs(entry.summary.fcpMs)} | ${formatMs(entry.summary.lcpMs)} | ${formatBytes(entry.summary.jsTransferBytes.median)} | ${errors} |`,
    );
  }

  if (report.skippedAuthenticatedRoutes.length > 0) {
    lines.push(
      "",
      `> Rotas autenticadas ignoradas (sem \`E2E_USER_EMAIL\`/\`E2E_USER_PASSWORD\` ou \`PERF_STORAGE_STATE\`): ${report.skippedAuthenticatedRoutes.map((r) => `\`${r}\``).join(", ")}.`,
    );
  }

  return `${lines.join("\n")}\n`;
}
