import { CURRENT_APP_VERSION } from "../../config/release-notes-version";

export type ModuleName = "home" | "calendar" | "schedules" | "songs" | "events";
type Event =
  | { kind: "load"; module: ModuleName }
  | { kind: "error"; error: unknown; path: string };

function moduleForPath(path: string) {
  const segment = path.split("?")[0]?.split("/")[1];
  switch (segment) {
    case "": return "home";
    case "calendar":
    case "schedules":
    case "songs":
    case "events": return segment;
    default: return "other";
  }
}

function exception(error: unknown) {
  if (error instanceof TypeError) return "TypeError";
  if (error instanceof RangeError) return "RangeError";
  if (error instanceof SyntaxError) return "SyntaxError";
  if (error instanceof ReferenceError) return "ReferenceError";
  return "Error";
}

export function postHogConfig() {
  const token = process.env.POSTHOG_PROJECT_TOKEN;
  const region = process.env.POSTHOG_REGION;
  if (!token?.startsWith("phc_") || (region !== "eu" && region !== "us")) return;
  return { token, endpoint: `https://${region}.i.posthog.com/i/v0/e/` };
}

export async function capturePostHog(
  event: Event,
  headers: Record<string, string | string[] | undefined>,
) {
  const config = postHogConfig();
  if (!config || headers.dnt === "1" || headers["sec-gpc"] === "1" ||
      headers["next-router-prefetch"] || headers["next-router-segment-prefetch"] ||
      headers.purpose === "prefetch" || headers["sec-purpose"] === "prefetch") return;

  try {
    const moduleName = event.kind === "load" ? event.module : moduleForPath(event.path);
    const type = event.kind === "error" ? exception(event.error) : undefined;
    const response = await fetch(config.endpoint, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(1200),
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        api_key: config.token,
        event: type ? "$exception" : "module_load",
        distinct_id: crypto.randomUUID(),
        properties: {
          $process_person_profile: false,
          $geoip_disable: true,
          module: moduleName,
          version: CURRENT_APP_VERSION,
          environment: process.env.VERCEL_ENV ?? "local",
          ...(type && {
            $exception_list: [{ type, value: `Server error in ${moduleName}` }],
            $exception_fingerprint: `server:${moduleName}:${type}`,
          }),
        },
      }),
    });
    if (!response.ok) console.warn("[PostHog] HTTP", response.status);
  } catch {
    console.warn("[PostHog] Delivery failed");
  }
}
