import { describe, expect, it } from "bun:test";
import { createActorContext } from "../../shared/actor";
import { assertCanReadBible } from "./policy";
import { createInMemoryYouVersionPort } from "./repository";
import { verseQuerySchema } from "./schemas";
import { getVerse } from "./use-cases/get-verse";

const actor = createActorContext({
  userId: "user-1",
  email: "user@church.test",
  organizationId: "org-1",
  role: "member",
  requestId: "r1",
  authType: "session",
});

describe("bible verse of the day", () => {
  it("falls back to a public verse when the port returns null", async () => {
    const deps = { youVersion: createInMemoryYouVersionPort() };
    const verse = await getVerse(deps, actor, {});
    expect(verse.reference).toBe("Salmos 119:105");
    expect(verse.version).toBe("NVI");
    expect(JSON.stringify(verse)).not.toContain("apiKey");
    expect(JSON.stringify(verse)).not.toContain("token");
  });

  it("falls back when the upstream port throws", async () => {
    const deps = {
      youVersion: {
        async getVerseOfTheDay() {
          throw new Error("upstream offline");
        },
      },
    };
    await expect(getVerse(deps, actor, { language: "pt-BR" })).resolves.toMatchObject({
      reference: "Salmos 119:105",
    });
  });

  it("exposes only the safe public fields of an upstream verse", async () => {
    const deps = {
      youVersion: createInMemoryYouVersionPort({
        verse: {
          reference: "João 3:16",
          text: "Deus amou o mundo.",
          version: "NVI",
          imageUrl: "https://utfs.io/f/verse.png",
          // Extra vendor fields must never reach callers.
          ...({ apiKey: "super-secret", passageId: "JHN.3.16" } as Record<string, unknown>),
        } as never,
      }),
    };
    const verse = await getVerse(deps, actor, { reference: "João 3:16" });
    expect(verse).toEqual({
      reference: "João 3:16",
      text: "Deus amou o mundo.",
      version: "NVI",
      imageUrl: "https://utfs.io/f/verse.png",
    });
    expect(JSON.stringify(verse)).not.toContain("super-secret");
  });

  it("requires an organization and blocks impersonation", async () => {
    expect(() =>
      assertCanReadBible(createActorContext({ ...actor, organizationId: null })),
    ).toThrow("organization");
    expect(() =>
      assertCanReadBible(createActorContext({ ...actor, impersonatorId: "op-1" })),
    ).toThrow("impersonation");
    await expect(
      getVerse(
        { youVersion: createInMemoryYouVersionPort() },
        createActorContext({ ...actor, organizationId: null }),
      ),
    ).rejects.toMatchObject({ code: "TENANT_REQUIRED" });
  });

  it("validates the query and rejects dangerous language tags", () => {
    expect(verseQuerySchema.parse({ language: "pt-BR" }).language).toBe("pt-BR");
    expect(() => verseQuerySchema.parse({ language: "pt-BR'; DROP" })).toThrow();
    expect(() => verseQuerySchema.parse({ reference: "x".repeat(121) })).toThrow();
  });
});
