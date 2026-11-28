import { describe, expect, it } from "bun:test";
import { createActorContext } from "../../shared/actor";
import { FixedClock } from "../../shared/clock";
import { assertCanAccessMedia } from "./policy";
import { createInMemoryMediaRepository } from "./repository";
import { mediaUrlSchema } from "./schemas";
import { getMediaMetadata } from "./use-cases/get-metadata";
import { listMedia } from "./use-cases/list";
import { removeMedia } from "./use-cases/remove";

const now = new Date("2026-12-10T10:00:00.000Z");
const admin = createActorContext({
  userId: "admin-1",
  email: "admin@church.test",
  organizationId: "org-1",
  role: "admin",
  requestId: "r1",
  authType: "session",
});
const uploader = createActorContext({ ...admin, userId: "user-2", role: "member" });
const stranger = createActorContext({ ...admin, userId: "user-3", role: "member" });

function setup() {
  return {
    storage: createInMemoryMediaRepository(new FixedClock(now), {
      media: [
        {
          id: "media-own",
          organizationId: "org-1",
          fileKey: "key-own",
          url: "https://utfs.io/f/own.png",
          fileName: "logo.png",
          contentType: "image/png",
          size: 1024,
          uploadedById: "user-2",
          createdAt: now,
        },
        {
          id: "media-foreign",
          organizationId: "org-2",
          url: "https://utfs.io/f/foreign.png",
          uploadedById: "user-2",
          createdAt: now,
        },
        {
          id: "media-unsafe",
          organizationId: "org-1",
          url: "javascript:alert(1)",
          uploadedById: "user-2",
          createdAt: now,
        },
      ],
    }),
  };
}

describe("media URL and tenant security", () => {
  it("accepts only safe HTTPS media URLs at the schema boundary", () => {
    expect(mediaUrlSchema.parse("https://abc.ufs.sh/f/a.png")).toBe(
      "https://abc.ufs.sh/f/a.png",
    );
    expect(() => mediaUrlSchema.parse("javascript:alert(1)")).toThrow();
    expect(() => mediaUrlSchema.parse("http://evil.com/a.png")).toThrow();
    expect(() => mediaUrlSchema.parse("https://evil.com/utfs.io")).toThrow();
  });

  it("scopes every query to the active organization", async () => {
    const deps = setup();
    const page = await listMedia(deps, admin, { limit: 50 });
    expect(page.items.map((item) => item.id).sort()).toEqual([
      "media-own",
      "media-unsafe",
    ]);
    expect(page.meta.total).toBe(2);
    await expect(getMediaMetadata(deps, admin, "media-foreign")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(() =>
      assertCanAccessMedia(uploader, {
        id: "x",
        organizationId: "org-2",
        fileKey: "k",
        url: "https://utfs.io/f/x.png",
        fileName: "x.png",
        contentType: "image/png",
        size: 1,
        uploadedById: "user-2",
        createdAt: now,
      }),
    ).toThrow("Organization mismatch");
  });

  it("lets admins or the uploader read/remove, but never exposes unsafe URLs", async () => {
    const deps = setup();
    expect((await getMediaMetadata(deps, admin, "media-own")).url).toBe(
      "https://utfs.io/f/own.png",
    );
    expect((await getMediaMetadata(deps, uploader, "media-unsafe")).url).toBeNull();
    const listed = await listMedia(deps, uploader, {});
    expect(listed.items.find((item) => item.id === "media-unsafe")?.url).toBeNull();
    await expect(getMediaMetadata(deps, stranger, "media-own")).rejects.toThrow("uploader");
    await expect(removeMedia(deps, stranger, "media-own")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(await removeMedia(deps, uploader, "media-own")).toEqual({ id: "media-own" });
    await expect(getMediaMetadata(deps, admin, "media-own")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("blocks impersonation and requires an active organization", async () => {
    const deps = setup();
    await expect(
      getMediaMetadata(deps, createActorContext({ ...admin, impersonatorId: "op-1" }), "media-own"),
    ).rejects.toThrow("impersonation");
    await expect(
      listMedia(deps, createActorContext({ ...admin, organizationId: null })),
    ).rejects.toMatchObject({ code: "TENANT_REQUIRED" });
  });
});
