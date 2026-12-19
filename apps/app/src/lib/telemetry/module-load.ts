import { headers } from "next/headers";
import { after } from "next/server";
import { capturePostHog, postHogConfig, type ModuleName } from "./posthog";

export async function trackModuleLoad(module: ModuleName) {
  if (!postHogConfig()) return;
  const request = await headers();
  const signals = Object.fromEntries(
    ["dnt", "sec-gpc", "next-router-prefetch", "next-router-segment-prefetch", "purpose", "sec-purpose"]
      .map((key) => [key, request.get(key) ?? undefined]),
  );
  after(() => capturePostHog({ kind: "load", module }, signals));
}
