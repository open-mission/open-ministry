import { describe, expect, it } from "bun:test";
import { createAppDeps } from "../../container";
import { createActorContext } from "../../shared/actor";
import { FixedClock } from "../../shared/clock";
import { createInMemoryDepartmentRepository } from "../departments/repository";
import {
  assertCanCreateSong,
  assertCanManageSong,
  assertCanWriteArrangement,
} from "./policy";
import {
  normalizeTone,
  parseSongSections,
  semitonesBetween,
  transposeChord,
  transposeChordPro,
} from "./chords";
import {
  createSong,
  deleteSong,
  getSong,
  listSongs,
  updateSong,
} from "./use-cases/catalog";
import { getOfflineSongs, getStageSong } from "./use-cases/stage";
import { transposeSong } from "./use-cases/online";
import { songSchema } from "./schemas";
import {
  getArrangements,
  saveFormation,
  saveSectionNotes,
} from "./use-cases/arrangements";

const now = new Date("2026-12-10T10:00:00.000Z");
const admin = createActorContext({
  userId: "admin-1",
  email: "admin@church.test",
  organizationId: "org-1",
  personId: "person-admin",
  role: "admin",
  requestId: "r1",
  authType: "session",
});
const member = createActorContext({
  ...admin,
  userId: "u2",
  role: "member",
  personId: "person-2",
  departmentIds: ["dept-1"],
});
const leader = createActorContext({
  ...admin,
  userId: "u3",
  role: "member",
  personId: "person-3",
  departmentIds: ["dept-1"],
  ledDepartmentIds: ["dept-1"],
});

function setup() {
  const clock = new FixedClock(now);
  const departments = createInMemoryDepartmentRepository(clock, {
    functions: { "dept-1": [{ id: "fn-1", name: "Vocal" }] },
  });
  const deps = createAppDeps({ clock, departments });
  return deps;
}

async function seedMusic(deps: ReturnType<typeof setup>) {
  await deps.permissions.setModuleEnabled("org-1", "music", true);
  await deps.departments.create("org-1", { name: "Louvor" });
  await deps.departments.setModule("org-1", "dept-1", "music", true);
  await deps.departments.addMember("org-1", "dept-1", "person-2", false);
  await deps.departments.addMember("org-1", "dept-1", "person-3", true);
}

const songInput = {
  title: "Cantai ao Senhor",
  artist: "Artista",
  tone: "G",
  capo: 0,
  chords: "[Verso]\nG C D\n[Refrão]\nEm C G",
  lyrics: "Cantai ao Senhor",
  tags: ["louvor"],
};

describe("songs policy and security", () => {
  it("requires the music module for reads and creation", async () => {
    const deps = setup();
    await expect(listSongs(deps, admin, {})).rejects.toThrow("disabled");
    await seedMusic(deps);
    expect((await listSongs(deps, admin, {})).items).toEqual([]);
  });

  it("restricts createSong to admins or leaders of a music department", async () => {
    const deps = setup();
    await seedMusic(deps);
    expect(() => assertCanCreateSong(member, ["dept-1"])).toThrow("Only administrators or leaders");
    expect(() => assertCanCreateSong(leader, ["dept-1"])).not.toThrow();
    await expect(createSong(deps, member, songInput)).rejects.toThrow("Only administrators or leaders");
    const created = await createSong(deps, leader, songInput);
    expect(created.organizationId).toBe("org-1");
  });

  it("blocks impersonation and non-admin management", async () => {
    const deps = setup();
    await seedMusic(deps);
    expect(() => assertCanManageSong(member)).toThrow("Only church administrators");
    expect(() =>
      assertCanCreateSong(
        createActorContext({ ...leader, impersonatorId: "platform-1" }),
        ["dept-1"],
      ),
    ).toThrow("impersonation");
    const created = await createSong(deps, admin, songInput);
    await expect(updateSong(deps, member, created.id, { title: "Hack" })).rejects.toThrow("Only church administrators");
    await expect(deleteSong(deps, member, created.id)).rejects.toThrow("Only church administrators");
  });

  it("restricts arrangement writes to leaders and validates formation functions", async () => {
    const deps = setup();
    await seedMusic(deps);
    const created = await createSong(deps, admin, songInput);
    expect(() => assertCanWriteArrangement(member, "dept-1")).toThrow("Only the department leader");
    await expect(
      saveSectionNotes(deps, member, created.id, {
        departmentId: "dept-1",
        notes: [{ sectionKey: "refrao", note: "nota" }],
      }),
    ).rejects.toThrow("Only the department leader");
    await expect(
      saveFormation(deps, leader, created.id, { departmentId: "dept-1", functionIds: ["foreign-fn"] }),
    ).rejects.toThrow("Function does not belong");
    expect(
      await saveFormation(deps, leader, created.id, { departmentId: "dept-1", functionIds: ["fn-1"] }),
    ).toMatchObject({ functionIds: ["fn-1"] });
    const arrangements = await getArrangements(deps, leader, created.id);
    expect(arrangements.find((item) => item.departmentId === "dept-1")?.selectedFunctionIds).toEqual(["fn-1"]);
  });

  it("returns only accessible notes in the stage payload with a cache version", async () => {
    const deps = setup();
    await seedMusic(deps);
    const created = await createSong(deps, admin, songInput);
    await saveSectionNotes(deps, leader, created.id, {
      departmentId: "dept-1",
      notes: [{ sectionKey: "refrao", note: "nota de palco" }],
    });
    const stage = await getStageSong(deps, member, created.id);
    expect(stage.title).toBe("Cantai ao Senhor");
    expect(stage.version).toBeTruthy();
    expect(stage.notes.refrao).toBe("nota de palco");
    expect(JSON.stringify(stage)).not.toContain("createdById");
    expect(JSON.stringify(stage)).not.toContain("organizationId");
  });
});

describe("wave 4 audit regressions", () => {
  it("blocks readers outside music departments on stage offline arrangements and transpose", async () => {
    const deps = setup();
    await seedMusic(deps);
    const created = await createSong(deps, admin, songInput);
    const outsider = createActorContext({
      ...member,
      userId: "u9",
      personId: "person-9",
      departmentIds: [],
    });
    await expect(getStageSong(deps, outsider, created.id)).rejects.toThrow("not part of a department");
    await expect(getOfflineSongs(deps, outsider)).rejects.toThrow("not part of a department");
    await expect(getArrangements(deps, outsider, created.id)).rejects.toThrow("not part of a department");
    await expect(
      transposeSong(deps, outsider, created.id, { tone: "A" }),
    ).rejects.toThrow("not part of a department");
  });

  it("clears formation with an empty function list", async () => {
    const deps = setup();
    await seedMusic(deps);
    const created = await createSong(deps, admin, songInput);
    await saveFormation(deps, leader, created.id, {
      departmentId: "dept-1",
      functionIds: ["fn-1"],
    });
    await saveFormation(deps, leader, created.id, {
      departmentId: "dept-1",
      functionIds: [],
    });
    const arrangements = await getArrangements(deps, leader, created.id);
    expect(arrangements.find((item) => item.departmentId === "dept-1")?.selectedFunctionIds).toEqual([]);
  });

  it("rejects dangerous URL schemes and oversized tag lists", () => {
    const base = { title: "Musica", tags: [] };
    expect(() => songSchema.parse({ ...base, youtubeUrl: "javascript:alert(1)" })).toThrow();
    expect(() => songSchema.parse({ ...base, spotifyUrl: "data:text/html,x" })).toThrow();
    expect(songSchema.parse({ ...base, youtubeUrl: "https://youtu.be/abc" }).youtubeUrl).toBe(
      "https://youtu.be/abc",
    );
    expect(() =>
      songSchema.parse({ ...base, tags: Array.from({ length: 31 }, (_, i) => `tag-${i}`) }),
    ).toThrow();
  });

  it("returns 404 semantics for a missing song", async () => {
    const deps = setup();
    await seedMusic(deps);
    await expect(getSong(deps, admin, "missing-song")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("chords and transposition", () => {
  it("normalizes tones and converts semitone distances", () => {
    expect(normalizeTone("bb")).toBe("A#");
    expect(normalizeTone("B#")).toBe("C");
    expect(semitonesBetween("C", "D")).toBe(2);
  });

  it("transposes chords preserving quality and slash bass", () => {
    expect(transposeChord("D/F#", 2)).toBe("E/G#");
    expect(transposeChord("Am", -1)).toBe("Abm");
  });

  it("transposes only chord lines and keeps section headers", () => {
    const source = "[Verso]\nG C D\nletra G";
    const result = transposeChordPro(source, 2);
    expect(result).toContain("[Verso]");
    expect(result).toContain("A D E");
    expect(result).toContain("letra G");
    expect(parseSongSections(source)[0].name).toBe("Verso");
  });
});
