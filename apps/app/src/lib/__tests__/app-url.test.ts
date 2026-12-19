import { afterEach, expect, test } from "bun:test";
import { getAppBaseUrl } from "../app-url";

const keys = ["VERCEL_ENV", "VERCEL_GIT_COMMIT_REF", "VERCEL_URL", "BETTER_AUTH_URL"] as const;
const original = { ...process.env };

afterEach(() => {
  for (const key of keys) {
    const value = original[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test("only develop previews use the registered staging OAuth origin", () => {
  process.env.VERCEL_ENV = "preview";
  process.env.VERCEL_GIT_COMMIT_REF = "develop";
  process.env.VERCEL_URL = "unique-deploy.vercel.app";
  process.env.BETTER_AUTH_URL = "https://app.openministry.online/";
  expect(getAppBaseUrl()).toBe("https://staging.openministry.online");

  process.env.VERCEL_GIT_COMMIT_REF = "feature/example";
  expect(getAppBaseUrl()).toBe("https://unique-deploy.vercel.app");

  process.env.VERCEL_GIT_COMMIT_REF = "develop";
  process.env.VERCEL_ENV = "production";
  expect(getAppBaseUrl()).toBe("https://app.openministry.online");

  delete process.env.VERCEL_ENV;
  delete process.env.VERCEL_URL;
  delete process.env.BETTER_AUTH_URL;
  expect(getAppBaseUrl()).toBe("http://localhost:3000");
});
