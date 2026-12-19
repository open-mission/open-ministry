import type { Instrumentation } from "next";

import { appLogger } from "./lib/telemetry/logger";
import { capturePostHog } from "./lib/telemetry/posthog";

export const onRequestError: Instrumentation.onRequestError = (
  error,
  request,
  context,
) => {
  appLogger.error(error instanceof Error ? error : String(error), {
    routerKind: context.routerKind,
    routePath: context.routePath,
    routeType: context.routeType,
  });
  return capturePostHog({ kind: "error", error, path: request.path }, request.headers);
};
