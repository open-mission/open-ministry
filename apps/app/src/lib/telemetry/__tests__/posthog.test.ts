import { afterEach, expect, it, spyOn } from "bun:test";
import { capturePostHog } from "../posthog";

const original = { ...process.env };
const load = { kind: "load", module: "calendar" } as const;

function setup() {
  process.env.POSTHOG_PROJECT_TOKEN = "phc_test";
  process.env.POSTHOG_REGION = "eu";
  return spyOn(globalThis, "fetch").mockResolvedValue(new Response("ok"));
}

afterEach(() => {
  for (const key of ["POSTHOG_PROJECT_TOKEN", "POSTHOG_REGION"]) {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }
});

it("skips disabled, invalid, opted-out and speculative requests", async () => {
  const send = setup();
  try {
    for (const key of ["dnt", "sec-gpc", "next-router-prefetch", "next-router-segment-prefetch"]) {
      await capturePostHog(load, { [key]: "1" });
    }
    await capturePostHog(load, { purpose: "prefetch" });
    process.env.POSTHOG_REGION = "invalid";
    await capturePostHog(load, {});
    delete process.env.POSTHOG_PROJECT_TOKEN;
    process.env.POSTHOG_REGION = "us";
    await capturePostHog(load, {});
    expect(send).not.toHaveBeenCalled();
  } finally {
    send.mockRestore();
  }
});

it("sends independent events without paths, headers, error details or profiles", async () => {
  const send = setup();
  try {
    await capturePostHog(load, { cookie: "private-cookie" });
    const error = new TypeError("private-email@example.org");
    error.name = "private-name";
    await capturePostHog({ kind: "error", error, path: "/events/private-id?q=private" }, {});
    expect(send.mock.calls[0]?.[0]).toBe("https://eu.i.posthog.com/i/v0/e/");
    expect(JSON.stringify(send.mock.calls)).not.toContain("private");
    const [view, failure] = send.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    expect(view.event).toBe("module_load");
    expect(view.properties).toMatchObject({ module: "calendar", $process_person_profile: false });
    expect(view.distinct_id).not.toBe(failure.distinct_id);
    expect(failure.event).toBe("$exception");
    expect(failure.properties.$exception_list[0].type).toBe("TypeError");
    expect(failure.properties.module).toBe("events");
  } finally {
    send.mockRestore();
  }
});

it("does not propagate transport failures", async () => {
  const send = setup().mockRejectedValue(new Error("private"));
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  try {
    await capturePostHog(load, {});
    expect(warn).toHaveBeenCalledWith("[PostHog] Delivery failed");
  } finally {
    send.mockRestore();
    warn.mockRestore();
  }
});
