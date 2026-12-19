import { readFile } from "node:fs/promises";
import path from "node:path";

/** Local single-file UMD bundle of @scalar/api-reference — no CDN, no chunks, no CSP relaxation. */
// Keep each read statically traceable so Next includes only the local bundle.
const readers = [
  () => readFile(path.join(process.cwd(), "../../node_modules/@scalar/api-reference/dist/browser/standalone.js")),
  () => readFile(path.join(process.cwd(), "node_modules/@scalar/api-reference/dist/browser/standalone.js")),
  () => readFile(path.join(process.cwd(), "../node_modules/@scalar/api-reference/dist/browser/standalone.js")),
];

export async function GET() {
  for (const readBundle of readers) {
    try {
      const source = await readBundle();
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
