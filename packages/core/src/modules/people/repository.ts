import { paginate, type Page } from "../../shared/pagination";
import type { ClockPort } from "../../shared/clock";
import type { MoodRecord, PeopleRepositoryPort, PersonRecord } from "./ports";
import type { MoodInput, PersonInput, UpdatePersonInput } from "./schemas";
import { isBirthdayInMonth } from "./policy";

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export function createInMemoryPeopleRepository(clock: ClockPort, seed: {
  people?: readonly PersonRecord[];
  moods?: readonly MoodRecord[];
  departmentIds?: Readonly<Record<string, readonly string[]>>;
  departmentMembers?: Readonly<Record<string, readonly string[]>>;
  memberUserIds?: readonly string[];
} = {}): PeopleRepositoryPort {
  const people: Mutable<PersonRecord>[] = (seed.people ?? []).map((item) => ({ ...item }));
  const moods: Mutable<MoodRecord>[] = (seed.moods ?? []).map((item) => ({ ...item }));
  const departments = new Map(Object.entries(seed.departmentIds ?? {}));
  const departmentMembers = seed.departmentMembers ?? {};
  const memberUserIds = new Set(seed.memberUserIds ?? []);
  let sequence = 0;

  const scoped = (organizationId: string, personId: string): Mutable<PersonRecord> | undefined =>
    people.find((item) => item.organizationId === organizationId && item.id === personId);

  return {
    async list(organizationId, filter) {
      let rows = people.filter((item) => item.organizationId === organizationId);
      if (filter.search) {
        const term = filter.search.toLowerCase();
        rows = rows.filter((item) =>
          item.name.toLowerCase().includes(term) || (item.email ?? "").toLowerCase().includes(term),
        );
      }
      if (filter.departmentId) {
        rows = rows.filter((item) =>
          (departments.get(item.id) ?? []).includes(filter.departmentId as string),
        );
      }
      if (filter.hasAccount === "linked") rows = rows.filter((item) => Boolean(item.userId));
      if (filter.hasAccount === "unlinked") rows = rows.filter((item) => !item.userId);
      if (filter.birthdayMonth) {
        rows = rows.filter((item) => isBirthdayInMonth(item.birthday, filter.birthdayMonth as number));
      }
      rows.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
      const page = paginate(rows, { page: filter.page, limit: filter.limit });
      return page as Page<PersonRecord>;
    },
    async findById(organizationId, personId) {
      const person = scoped(organizationId, personId);
      return person ? { ...person } : null;
    },
    async findByEmail(organizationId, email) {
      const person = people.find(
        (item) => item.organizationId === organizationId && item.email?.toLowerCase() === email.toLowerCase(),
      );
      return person ? { ...person } : null;
    },
    async findByUserId(organizationId, userId) {
      const person = people.find(
        (item) => item.organizationId === organizationId && item.userId === userId,
      );
      return person ? { ...person } : null;
    },
    async create(organizationId, input: PersonInput) {
      const record: PersonRecord = {
        id: `person-${++sequence}`,
        organizationId,
        userId: null,
        name: input.name,
        email: input.email ?? null,
        phone: input.phone ?? null,
        birthday: input.birthday ?? null,
        createdAt: clock.now(),
        updatedAt: clock.now(),
      };
      people.push(record);
      return { ...record };
    },
    async update(organizationId, personId, input: UpdatePersonInput) {
      const person = scoped(organizationId, personId);
      if (!person) throw new Error(`Person ${personId} not found.`);
      Object.assign(person, {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.birthday !== undefined ? { birthday: input.birthday } : {}),
        updatedAt: clock.now(),
      });
      return { ...person };
    },
    async remove(organizationId, personId) {
      const index = people.findIndex(
        (item) => item.organizationId === organizationId && item.id === personId,
      );
      if (index >= 0) people.splice(index, 1);
    },
    async setLink(organizationId, personId, userId) {
      const person = scoped(organizationId, personId);
      if (!person) throw new Error(`Person ${personId} not found.`);
      person.userId = userId;
    },
    async listDepartmentIds(organizationId, personId) {
      const person = scoped(organizationId, personId);
      return person ? (departments.get(person.id) ?? []) : [];
    },
    async listPersonIdsByDepartments(_organizationId, departmentIds) {
      return [...new Set(departmentIds.flatMap((id) => [...(departmentMembers[id] ?? [])]))];
    },
    async hasOrganizationMembership(_organizationId, userId) {
      return memberUserIds.has(userId);
    },
    async listAssignments() {
      return [];
    },
    async listMoods(organizationId, personId, limit) {
      return moods
        .filter((item) => item.organizationId === organizationId && item.personId === personId)
        .slice(0, limit)
        .map((item) => ({ ...item }));
    },
    async listOrganizationMoods(organizationId, since, personIds) {
      return moods
        .filter(
          (item) =>
            item.organizationId === organizationId &&
            item.date >= since &&
            (!personIds || personIds.includes(item.personId)),
        )
        .map((item) => ({ ...item }));
    },
    async upsertMood(organizationId, personId, userId, date, input: MoodInput) {
      const existing = moods.find(
        (item) => item.organizationId === organizationId && item.personId === personId && item.date === date,
      );
      if (existing) {
        Object.assign(existing, { ...input, notes: input.notes ?? null, userId });
        return { ...existing };
      }
      const record: MoodRecord = {
        id: `mood-${++sequence}`,
        organizationId,
        personId,
        userId,
        date,
        score: input.score,
        needsPrayer: input.needsPrayer ?? false,
        needsTalk: input.needsTalk ?? false,
        notes: input.notes ?? null,
        createdAt: clock.now(),
      };
      moods.push(record);
      return { ...record };
    },
  };
}
