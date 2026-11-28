import { describe, expect, it } from "bun:test";
import { downloadUrlSchema, jobIdSchema } from "./schemas";
import { isSafeDownloadUrl } from "./security";

describe("job download URL security", () => {
  it("accepts only HTTPS on the official UploadThing hosts", () => {
    expect(isSafeDownloadUrl("https://abc123.ufs.sh/f/arquivo.pdf")).toBe(true);
    expect(isSafeDownloadUrl("https://utfs.io/f/arquivo.pdf")).toBe(true);
    expect(isSafeDownloadUrl("https://ufs.sh/f/arquivo.pdf")).toBe(true);
  });

  it("rejects javascript:, plain http and look-alike hosts", () => {
    expect(isSafeDownloadUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeDownloadUrl("data:text/html,x")).toBe(false);
    expect(isSafeDownloadUrl("http://evil.com/arquivo.pdf")).toBe(false);
    expect(isSafeDownloadUrl("http://abc123.ufs.sh/f/arquivo.pdf")).toBe(false);
    expect(isSafeDownloadUrl("https://evil.com/abc.ufs.sh")).toBe(false);
    expect(isSafeDownloadUrl("https://utfs.io.evil.com/f.pdf")).toBe(false);
    expect(isSafeDownloadUrl("//evil.com/f.pdf")).toBe(false);
    expect(isSafeDownloadUrl("not a url")).toBe(false);
    expect(isSafeDownloadUrl("")).toBe(false);
  });

  it("rejects userinfo tricks that spoof a trusted hostname", () => {
    expect(isSafeDownloadUrl("https://user:pass@abc123.ufs.sh/f.pdf")).toBe(false);
    expect(isSafeDownloadUrl("https://evil.com@utfs.io/f.pdf")).toBe(false);
  });

  it("validates URLs and ids at the schema boundary", () => {
    expect(downloadUrlSchema.parse("https://utfs.io/f/ok.pdf")).toBe(
      "https://utfs.io/f/ok.pdf",
    );
    expect(() => downloadUrlSchema.parse("javascript:alert(1)")).toThrow();
    expect(() => downloadUrlSchema.parse("http://evil.com/x.pdf")).toThrow();
    expect(jobIdSchema.parse("job_abc-123")).toBe("job_abc-123");
    expect(() => jobIdSchema.parse("../etc/passwd")).toThrow();
  });
});
