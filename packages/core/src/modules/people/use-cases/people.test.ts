import { describe, expect, it } from "bun:test";
import { createAppDeps } from "../../../container";
import { createActorContext } from "../../../shared/actor";
import { FixedClock } from "../../../shared/clock";
import { createPerson } from "./create-person";
import { deletePerson } from "./delete-person";
import { getPerson } from "./get-person";
import { getMoodOverview } from "./get-mood-overview";
import { saveMood } from "./save-mood";

const now = new Date("2026-01-01T12:00:00.000Z");
const base = {
  userId: "admin-1",
  email: "admin@church.test",
  emailVerified: true,
  organizationId: "org-1",
  personId: "person-admin",
  role: "admin" as const,
  requestId: "r1",
  authType: "session" as const,
};
const admin = createActorContext(base);
const volunteer = createActorContext({ ...base, userId: "u2", role: "member", personId: "person-2" });
const leader = createActorContext({ ...base, userId: "u3", role: "member", personId: "person-3", ledDepartmentIds: ["dept-1"] });

function setup() {
  return createAppDeps({ clock: new FixedClock(now) });
}

describe("people use cases", () => {
  it("creates people only as admin and keeps email unique per church", async () => {
    const deps = setup();
    const person = await createPerson(deps, admin, {
      name: "Maria",
      email: "maria@church.test",
      phone: null,
      birthday: null,
    });
    expect(person.userId).toBeNull();
    await expect(
      createPerson(deps, volunteer, { name: "Evil", email: "evil@church.test" }),
    ).rejects.toThrow("Only church administrators");
    await expect(
      createPerson(deps, admin, { name: "Other", email: "MARIA@church.test" }),
    ).rejects.toThrow("already exists");
  });

  it("hides private profile fields from non-admin readers", async () => {
    const deps = setup();
    const person = await deps.people.create("org-1", {
      name: "Maria",
      email: "maria@church.test",
      phone: "11999999999",
      birthday: "1990-01-01",
    });
    await deps.people.setLink("org-1", person.id, "u2");
    const self = createActorContext({ ...volunteer, personId: person.id });
    const detail = await getPerson(deps, self, person.id);
    expect(detail.person.email).toBe("maria@church.test");
    const otherMember = createActorContext({ ...volunteer, userId: "u-other", personId: "person-other" });
    const unrelated = await getPerson(deps, otherMember, person.id).catch(() => null);
    expect(unrelated).toBeNull();
    const adminDetail = await getPerson(deps, admin, person.id);
    expect(adminDetail.person.email).toBe("maria@church.test");
  });

  it("restricts the mood overview and self check-in", async () => {
    const deps = setup();
    await expect(getMoodOverview(deps, volunteer)).rejects.toThrow("church leaders");
    const overview = await getMoodOverview(deps, leader);
    expect(overview.total).toBe(0);
    await expect(saveMood(deps, volunteer, { score: 4 })).rejects.toThrow("Person not found.");
  });

  it("records your own mood with a Sao Paulo date key", async () => {
    const deps = setup();
    await deps.people.create("org-1", { name: "Volunteer", email: "u2@church.test" });
    const person = await deps.people.findByEmail("org-1", "u2@church.test");
    const withPerson = createActorContext({ ...volunteer, personId: person!.id });
    await deps.people.setLink("org-1", person!.id, "u2");
    const saved = await saveMood(deps, withPerson, { score: 5, needsPrayer: true });
    expect(saved.date).toBe("2026-01-01");
    expect(saved.score).toBe(5);
  });

  it("requires force to delete a linked person", async () => {
    const deps = setup();
    const person = await deps.people.create("org-1", { name: "Linked", email: "linked@church.test" });
    await deps.people.setLink("org-1", person.id, "u9");
    await expect(deletePerson(deps, admin, person.id, false)).rejects.toThrow("force");
    await expect(deletePerson(deps, admin, person.id, true)).resolves.toEqual({ id: person.id });
  });
});
