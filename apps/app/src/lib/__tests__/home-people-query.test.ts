import { beforeEach, describe, expect, it, mock } from "bun:test";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

mock.module("server-only", () => ({}));

const schema = await import("@/db/schema");

type MockRow = {
  id: string;
  userId: string | null;
  name: string;
  email: string | null;
  image: string | null;
  phone: string | null;
  birthday: string | null;
  linkedUserId: string | null;
  linkedUserName: string | null;
  linkedUserEmail: string | null;
  linkedUserImage: string | null;
  linkedUserBirthday: string | null;
};

type SubqueryCall = {
  kind: "viewerDepartments" | "visibleMembers";
  table?: unknown;
  joinedTable?: unknown;
  where?: unknown;
};

const state = {
  rows: [] as MockRow[],
  existsRows: [] as unknown[],
  selectCalls: [] as string[][],
  mainFieldKeys: [] as string[],
  mainTable: undefined as unknown,
  mainJoinedTable: undefined as unknown,
  mainWhere: undefined as unknown,
  existsWhere: undefined as unknown,
  existsLimit: undefined as number | undefined,
  subqueries: [] as SubqueryCall[],
  cacheCalls: [] as Array<{ key: string; ttl: number; tags: string[] }>,
  reset() {
    this.rows = [];
    this.existsRows = [];
    this.selectCalls = [];
    this.mainFieldKeys = [];
    this.mainTable = undefined;
    this.mainJoinedTable = undefined;
    this.mainWhere = undefined;
    this.existsWhere = undefined;
    this.existsLimit = undefined;
    this.subqueries = [];
    this.cacheCalls = [];
  },
};

function mockSelect(fields: Record<string, unknown>) {
  const keys = Object.keys(fields);
  state.selectCalls.push(keys);

  if (keys.includes("userId") && keys.includes("linkedUserId")) {
    state.mainFieldKeys = keys;
    return {
      from: (table: unknown) => ({
        leftJoin: (joinedTable: unknown) => {
          state.mainTable = table;
          state.mainJoinedTable = joinedTable;
          return {
            where: (where: unknown) => {
              state.mainWhere = where;
              return Promise.resolve(state.rows);
            },
          };
        },
      }),
    } as any;
  }

  if (keys.length === 1 && keys[0] === "id") {
    return {
      from: (table: unknown) => ({
        where: (where: unknown) => {
          state.mainTable = state.mainTable ?? table;
          state.existsWhere = where;
          return {
            limit: (limit: number) => {
              state.existsLimit = limit;
              return Promise.resolve(state.existsRows);
            },
          };
        },
      }),
    } as any;
  }

  if (keys[0] === "departmentId") {
    const entry: SubqueryCall = { kind: "viewerDepartments" };
    state.subqueries.push(entry);
    return {
      from: (table: unknown) => {
        entry.table = table;
        return {
          innerJoin: (joinedTable: unknown) => {
            entry.joinedTable = joinedTable;
            return {
              where: (where: unknown) => {
                entry.where = where;
                return {
                  getSQL: () =>
                    sql`(select department_id from department_member)`,
                };
              },
            };
          },
        };
      },
    } as any;
  }

  const entry: SubqueryCall = { kind: "visibleMembers" };
  state.subqueries.push(entry);
  return {
    from: (table: unknown) => {
      entry.table = table;
      return {
        where: (where: unknown) => {
          entry.where = where;
          return { getSQL: () => sql`(select person_id from department_member)` };
        },
      };
    },
  } as any;
}

mock.module("@/db", () => ({
  db: {
    select: mockSelect,
    query: {
      person: {
        findMany: async () => [],
        findFirst: async () => null,
      },
    },
  },
}));

mock.module("@/lib/cache", () => ({
  remember: async (
    key: string,
    ttl: number,
    fetcher: () => Promise<unknown>,
    tags: string[] = [],
  ) => {
    state.cacheCalls.push({ key, ttl, tags });
    return fetcher();
  },
}));

const { getHomePeopleData } = await import("@/lib/people/queries");

const dialect = new PgDialect();
function renderWhere(where: unknown): string {
  return dialect
    .sqlToQuery(where as unknown as SQL)
    .sql.replaceAll('"', "");
}

function makeRow(overrides: Partial<MockRow> = {}): MockRow {
  return {
    id: "person-1",
    userId: null,
    name: "Pessoa",
    email: null,
    image: null,
    phone: null,
    birthday: null,
    linkedUserId: null,
    linkedUserName: null,
    linkedUserEmail: null,
    linkedUserImage: null,
    linkedUserBirthday: null,
    ...overrides,
  };
}

describe("getHomePeopleData", () => {
  beforeEach(() => {
    state.reset();
  });

  it("admin lê toda a igreja sem subquery de departamentos e projeta aniversários e membros de tarefas", async () => {
    state.rows = [
      makeRow({
        id: "p-lia",
        name: "Lia",
        birthday: "1990-03-10",
        phone: "(11) 99999-0000",
      }),
      makeRow({
        id: "p-ana",
        userId: "user-ana",
        name: "Ana Person",
        linkedUserId: "user-ana",
        linkedUserName: "Ana User",
        linkedUserEmail: "ana@church.org",
        linkedUserImage: "https://img/ana.png",
        linkedUserBirthday: "1988-07-04",
      }),
      makeRow({
        id: "p-bruno",
        userId: "user-bruno",
        name: "Bruno Person",
        email: "bruno@person.org",
        linkedUserId: "user-bruno",
        linkedUserName: "Bruno User",
        linkedUserEmail: "bruno@user.org",
      }),
    ];
    state.existsRows = [{ id: "p-lia" }];

    const result = await getHomePeopleData("org-1", {
      userId: "user-admin",
      isAdmin: true,
    });

    // Aniversário pode vir do usuário vinculado (fallback) e preserva o
    // telefone do registro de pessoa.
    expect(result.birthdayPeople.map((person) => person.id)).toEqual([
      "p-ana",
      "p-lia",
    ]);
    expect(result.birthdayPeople[0]?.user).toMatchObject({
      id: "user-ana",
      name: "Ana User",
      birthday: "1988-07-04",
    });
    expect(result.birthdayPeople[1]).toMatchObject({
      phone: "(11) 99999-0000",
      birthday: "1990-03-10",
    });

    // Somente quem tem conta entra em membros de tarefas; nome e e-mail usam
    // o mesmo fallback da home.
    expect(result.taskMembers).toEqual([
      {
        id: "p-ana",
        userId: "user-ana",
        personId: "p-ana",
        name: "Ana User",
        email: "ana@church.org",
      },
      {
        id: "p-bruno",
        userId: "user-bruno",
        personId: "p-bruno",
        name: "Bruno User",
        email: "bruno@person.org",
      },
    ]);
    expect(result.hasPeople).toBe(true);

    // Sem escopo de departamento para admin: só a consulta principal e a de
    // existência; campos de vínculo/atribuições não são carregados.
    expect(state.subqueries).toEqual([]);
    expect(state.selectCalls.length).toBe(2);
    expect(state.mainFieldKeys).not.toContain("createdAt");
    expect(state.mainFieldKeys).not.toContain("memberships");
    expect(state.mainFieldKeys).not.toContain("assignments");
    expect(state.mainJoinedTable).toBe(schema.user);
    expect(state.existsLimit).toBe(1);

    const mainWhere = renderWhere(state.mainWhere);
    expect(mainWhere).toContain("person.organization_id");
    expect(mainWhere).toContain("person.user_id");
    expect(mainWhere).toContain("person.birthday");
    expect(mainWhere).toContain("user.birthday");
    expect(mainWhere).not.toContain("department_member");

    expect(state.cacheCalls[0]).toMatchObject({
      key: "org:org-1:home-people:admin",
      ttl: 180,
      tags: ["people:org-1", "departments:org-1"],
    });
  });

  it("não-admin restringe a si mesmo e aos membros dos seus departamentos via subquery", async () => {
    state.rows = [
      makeRow({
        id: "p-colleague",
        userId: "user-colleague",
        name: "Colega",
        linkedUserId: "user-colleague",
        linkedUserName: "Colega",
        linkedUserEmail: "colega@church.org",
      }),
    ];
    state.existsRows = [{ id: "p-colleague" }];

    const result = await getHomePeopleData("org-1", {
      userId: "user-1",
      isAdmin: false,
    });

    expect(result.taskMembers).toHaveLength(1);
    expect(result.taskMembers[0]?.id).toBe("p-colleague");

    expect(state.subqueries.map((entry) => entry.kind)).toEqual([
      "viewerDepartments",
      "visibleMembers",
    ]);
    expect(state.subqueries[0]?.table).toBe(schema.departmentMember);
    expect(state.subqueries[0]?.joinedTable).toBe(schema.person);
    expect(state.subqueries[1]?.table).toBe(schema.departmentMember);

    const mainWhere = renderWhere(state.mainWhere);
    expect(mainWhere).toContain("person.organization_id");
    expect(mainWhere).toContain("person.user_id");
    expect(mainWhere).toContain("department_member");
    expect(mainWhere).toContain(" or ");

    expect(state.cacheCalls[0]).toMatchObject({
      key: "org:org-1:home-people:user:user-1",
      ttl: 180,
      tags: ["people:org-1", "departments:org-1"],
    });
  });

  it("preserva o onboarding quando existe pessoa sem aniversário e sem conta", async () => {
    state.rows = [];
    state.existsRows = [{ id: "p-only" }];

    const withPeople = await getHomePeopleData("org-1", {
      userId: "user-admin",
      isAdmin: true,
    });

    expect(withPeople).toEqual({
      birthdayPeople: [],
      taskMembers: [],
      hasPeople: true,
    });

    state.reset();
    state.rows = [];
    state.existsRows = [];

    const emptyChurch = await getHomePeopleData("org-1", {
      userId: "user-admin",
      isAdmin: true,
    });

    expect(emptyChurch.hasPeople).toBe(false);
  });
});
