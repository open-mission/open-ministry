import { describe, expect, it } from "bun:test";

import { CURRENT_APP_VERSION } from "@/config/release-notes-version";
import { releaseNotesStore } from "@/lib/release-notes-store";

describe("releaseNotesStore", () => {
  it("loads the current release on demand", async () => {
    await releaseNotesStore.open();

    expect(releaseNotesStore.getSnapshot().isOpen).toBe(true);
    expect(releaseNotesStore.getSnapshot().activeRelease?.version).toBe(
      CURRENT_APP_VERSION,
    );

    releaseNotesStore.close();
  });

  it("keeps historical release lookup available", async () => {
    await releaseNotesStore.open("1.2.0");

    expect(releaseNotesStore.getSnapshot().activeRelease?.version).toBe("1.2.0");

    releaseNotesStore.close();
  });

  it("imports the release history only through its on-demand loader", async () => {
    const source = await Bun.file(
      new URL("../release-notes-store.ts", import.meta.url),
    ).text();

    expect(source).toContain('import("@/config/release-notes")');
    expect(source).not.toMatch(
      /import\s*\{[^}]*RELEASE_NOTES[^}]*\}\s*from\s*["']@\/config\/release-notes["']/,
    );
  });
});
