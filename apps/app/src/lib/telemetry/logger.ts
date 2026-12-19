import {
  sanitizeLogAttributes,
  sanitizeTelemetryText,
} from "./sanitize";

type LogLevel = "trace" | "debug" | "info" | "warn" | "error";

function log(
  level: LogLevel,
  message: string,
  attributes?: Record<string, unknown>,
) {
  const cleanAttributes = sanitizeLogAttributes(attributes);
  const cleanMessage = sanitizeTelemetryText(message);
  const write = level === "trace" || level === "debug" ? console.debug : console[level];
  write(`[OpenMinistry:${level}] ${cleanMessage}`, cleanAttributes);
}

export const appLogger = {
  trace: (message: string, attributes?: Record<string, unknown>) =>
    log("trace", message, attributes),
  debug: (message: string, attributes?: Record<string, unknown>) =>
    log("debug", message, attributes),
  info: (message: string, attributes?: Record<string, unknown>) =>
    log("info", message, attributes),
  warn: (message: string, attributes?: Record<string, unknown>) =>
    log("warn", message, attributes),
  error(error: Error | string, attributes?: Record<string, unknown>) {
    const message =
      typeof error === "string" ? error : `${error.name}: ${error.message}`;
    log("error", message, {
      ...(error instanceof Error
        ? { errorName: error.name, errorStack: error.stack }
        : {}),
      ...attributes,
    });
  },
};

export const telemetryLogger = appLogger;

export const telemetryMetrics = {
  count(name: string, value = 1, tags?: Record<string, string | number>) {
    appLogger.debug(`Metric ${name}`, { value, ...tags });
  },
};
