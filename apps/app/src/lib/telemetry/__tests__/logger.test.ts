import { expect, it, spyOn } from "bun:test";
import { appLogger } from "../logger";

it("redacts personal data and omits nested payloads in error logs", () => {
  const write = spyOn(console, "error").mockImplementation(() => {});
  try {
    appLogger.error(new Error("Failure for member@example.org"), {
      token: "private-token",
      data: { notes: "private-note" },
      attempt: 2,
    });
    const output = JSON.stringify(write.mock.calls);
    expect(output).toContain("REDACTED_EMAIL");
    expect(output).not.toContain("member@example.org");
    expect(output).not.toContain("private-");
    expect(write.mock.calls[0]?.[1]).toMatchObject({ attempt: 2 });
  } finally {
    write.mockRestore();
  }
});
