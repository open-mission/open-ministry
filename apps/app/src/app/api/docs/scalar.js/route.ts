import { readFile } from "node:fs/promises";
import path from "node:path";

/** Local single-file UMD bundle of @scalar/api-reference — no CDN, no chunks, no CSP relaxation. */
const CANDIDATES = [
  path.join(process.cwd(), "node_modules/@scalar/api-reference/dist/browser/standalone.js"),
  path.join(process.cwd(), "../node_modules/@scalar/api-reference/dist/browser/standalone.js"),
  path.join(process.cwd(), "../../node_modules/@scalar/api-reference/dist/browser/standalone.js"),
];

export async function GET() {
  for (const candidate of CANDIDATES) {
    try {
      const source = await readFile(candidate);
      return new Response(source, {
        headers: {
          "Content-Type": "text/javascript; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch {
      continue;
    }
  }
  return new Response("/* Scalar bundle unavailable */", {
    status: 503,
    headers: { "Content-Type": "text/javascript; charset=utf-8" },
  });
}
