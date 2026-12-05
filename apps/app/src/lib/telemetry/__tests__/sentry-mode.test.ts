import { describe, expect, it } from "bun:test";

import {
  isSentryBuildEnabled,
  isSentryRuntimeEnabled,
} from "@/lib/telemetry/sentry-mode";

describe("Sentry só em produção", () => {
  it("inicializa o SDK apenas com NODE_ENV=production", () => {
    expect(isSentryRuntimeEnabled("production")).toBe(true);
    expect(isSentryRuntimeEnabled("development")).toBe(false);
    expect(isSentryRuntimeEnabled("test")).toBe(false);
    expect(isSentryRuntimeEnabled(undefined)).toBe(false);
  });

  it("só ativa o plugin de build em produção e com token de upload", () => {
    expect(
      isSentryBuildEnabled({ NODE_ENV: "production", SENTRY_AUTH_TOKEN: "token" }),
    ).toBe(true);
    expect(
      isSentryBuildEnabled({ NODE_ENV: "production", SENTRY_AUTH_TOKEN: "  " }),
    ).toBe(false);
    expect(isSentryBuildEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(
      isSentryBuildEnabled({ NODE_ENV: "development", SENTRY_AUTH_TOKEN: "token" }),
    ).toBe(false);
  });
});
