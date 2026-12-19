import type { Instrumentation } from "next";

import { appLogger } from "./lib/telemetry/logger";

export const onRequestError: Instrumentation.onRequestError = (
  error,
  _request,
  context,
) => {
  appLogger.error(error instanceof Error ? error : String(error), {
    routerKind: context.routerKind,
    routePath: context.routePath,
    routeType: context.routeType,
  });
};
