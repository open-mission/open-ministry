import { afterEach, expect, it, spyOn } from "bun:test";
import { measureEventDetail } from "../event-detail-timing";

const originalEnv = {
  nodeEnv: process.env.NODE_ENV,
  vercelEnv: process.env.VERCEL_ENV,
  timing: process.env.EVENT_DETAIL_TIMING,
};

afterEach(() => {
  restoreEnv("NODE_ENV", originalEnv.nodeEnv);
  restoreEnv("VERCEL_ENV", originalEnv.vercelEnv);
  restoreEnv("EVENT_DETAIL_TIMING", originalEnv.timing);
});

function restoreEnv(key: string, value: string | undefined) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

it("logs only fixed timing fields in Vercel preview", async () => {
  process.env.NODE_ENV = "production";
  process.env.VERCEL_ENV = "preview";
  delete process.env.EVENT_DETAIL_TIMING;
  const write = spyOn(console, "debug").mockImplementation(() => {});

  try {
    await measureEventDetail("event.header", async () => "private event title");

    const output = JSON.stringify(write.mock.calls);
    expect(output).toContain("Event detail server timing");
    expect(output).toContain('"operation":"event.header"');
    expect(output).toContain('"outcome":"success"');
    expect(output).toContain("durationMs");
    expect(output).not.toContain("private event title");
  } finally {
    write.mockRestore();
  }
});

it("stays off in production unless the deployment is a preview", async () => {
  process.env.NODE_ENV = "production";
  process.env.VERCEL_ENV = "production";
  process.env.EVENT_DETAIL_TIMING = "1";
  const write = spyOn(console, "debug").mockImplementation(() => {});

  try {
    await measureEventDetail("event.assignments", async () => []);
    expect(write).not.toHaveBeenCalled();
  } finally {
    write.mockRestore();
  }
});

it("allows explicit local opt-in and preserves the original error", async () => {
  process.env.NODE_ENV = "development";
  delete process.env.VERCEL_ENV;
  process.env.EVENT_DETAIL_TIMING = "1";
  const write = spyOn(console, "debug").mockImplementation(() => {});
  const originalError = new Error("private failure details");

  try {
    const result = measureEventDetail("event.departments", async () => {
      throw originalError;
    });

    await expect(result).rejects.toBe(originalError);
    const output = JSON.stringify(write.mock.calls);
    expect(output).toContain('"operation":"event.departments"');
    expect(output).toContain('"outcome":"error"');
    expect(output).not.toContain("private failure details");
  } finally {
    write.mockRestore();
  }
});
