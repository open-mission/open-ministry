import "server-only";

import { and, eq, inArray, isNotNull, or } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { remember } from "@/lib/cache";
import {
  clampOffset,
  clampPageLimit,
  paginationCacheSuffix,
  type PaginationOptions,
} from "@/lib/pagination";
import { normalizeEmail, personDisplayName } from "@/lib/person-format";

const PEOPLE_LIMIT_DEFAULT = 1000;
const PEOPLE_LIMIT_MAX = 2000;

export async function listPeople(
  organizationId: string,
  options?: PaginationOptions,
) {
  const limit = clampPageLimit(options?.limit, PEOPLE_LIMIT_DEFAULT, PEOPLE_LIMIT_MAX);
  const offset = clampOffset(options?.offset);

  return remember(
    `org:${organizationId}:people${paginationCacheSuffix(limit, offset, PEOPLE_LIMIT_DEFAULT)}`,
    180,
    async () => {
      const people = await db.query.person.findMany({
        where: eq(schema.person.organizationId, organizationId),
        with: { user: true },
        limit,
        offset,
      });

      if (people.length === 0) {
        return [];
      }

      const memberships = await db.query.departmentMember.findMany({
        where: inArray(
          schema.departmentMember.personId,
          people.map((item) => item.id),
        ),
        with: {
          department: true,
          assignments: {
            with: { function: true },
          },
        },
      });
      const membershipsByPerson = new Map<string, typeof memberships>();

      for (const membership of memberships) {
        const list = membershipsByPerson.get(membership.personId) ?? [];
        list.push(membership);
        membershipsByPerson.set(membership.personId, list);
      }

      return people
        .map((item) => ({
          ...item,
          memberships: membershipsByPerson.get(item.id) ?? [],
        }))
        .sort((a, b) =>
          personDisplayName(a).localeCompare(personDisplayName(b), "pt-BR"),
        );
    },
    [`people:${organizationId}`],
  );
}

export type PersonRecord = Awaited<ReturnType<typeof listPeople>>[number];

/**
 * Lean person projection shared by the dashboard and the calendar: identity
 * fields plus department links, without assignments/functions. Large churches
 * can have hundreds of people, and those nested relations are only needed by
 * the people and event screens.
 */
export async function listPeopleSummary(
  organizationId: string,
  options?: PaginationOptions,
) {
  const limit = clampPageLimit(options?.limit, PEOPLE_LIMIT_DEFAULT, PEOPLE_LIMIT_MAX);
  const offset = clampOffset(options?.offset);

  return remember(
    `org:${organizationId}:people:summary${paginationCacheSuffix(limit, offset, PEOPLE_LIMIT_DEFAULT)}`,
    180,
    async () => {
      const people = await db.query.person.findMany({
        where: eq(schema.person.organizationId, organizationId),
        columns: {
          id: true,
          userId: true,
          name: true,
          email: true,
          phone: true,
          image: true,
          birthday: true,
          createdAt: true,
        },
        with: {
          user: {
            columns: {
              id: true,
              name: true,
              email: true,
              image: true,
              birthday: true,
            },
          },
        },
        limit,
        offset,
      });

      if (people.length === 0) {
        return [];
      }

      const memberships = await db.query.departmentMember.findMany({
        where: inArray(
          schema.departmentMember.personId,
          people.map((item) => item.id),
        ),
        columns: { personId: true, departmentId: true, isLeader: true },
        with: {
          department: { columns: { name: true } },
        },
      });

      const membershipsByPerson = new Map<string, typeof memberships>();

      for (const membership of memberships) {
        const list = membershipsByPerson.get(membership.personId) ?? [];
        list.push(membership);
        membershipsByPerson.set(membership.personId, list);
      }

      return people
        .map((item) => ({
          ...item,
          memberships: membershipsByPerson.get(item.id) ?? [],
        }))
        .sort((a, b) =>
          personDisplayName(a).localeCompare(personDisplayName(b), "pt-BR"),
        );
    },
    [`people:${organizationId}`, `departments:${organizationId}`],
  );
}

export type PersonSummary = Awaited<
  ReturnType<typeof listPeopleSummary>
>[number];

export type HomeBirthdayPerson = {
  id: string;
  userId: string | null;
  name: string;
  email: string | null;
  image: string | null;
  phone: string | null;
  birthday: string | null;
  user: {
    id: string;
    name: string;
    email: string;
    image: string | null;
    birthday: string | null;
  } | null;
};

export type HomeTaskMember = {
  id: string;
  userId: string;
  personId: string;
  name: string;
  email: string | null;
};

export type HomePeopleData = {
  birthdayPeople: HomeBirthdayPerson[];
  taskMembers: HomeTaskMember[];
  hasPeople: boolean;
};

type HomePersonQueryRow = {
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

function buildHomePeopleVisibilityCondition(
  organizationId: string,
  viewerUserId: string,
) {
  const viewerDepartmentIds = db
    .select({ departmentId: schema.departmentMember.departmentId })
    .from(schema.departmentMember)
    .innerJoin(
      schema.person,
      eq(schema.person.id, schema.departmentMember.personId),
    )
    .where(
      and(
        eq(schema.person.organizationId, organizationId),
        eq(schema.person.userId, viewerUserId),
      ),
    );

  const visibleMemberPersonIds = db
    .select({ personId: schema.departmentMember.personId })
    .from(schema.departmentMember)
    .where(
      inArray(schema.departmentMember.departmentId, viewerDepartmentIds),
    );

  return or(
    eq(schema.person.userId, viewerUserId),
    inArray(schema.person.id, visibleMemberPersonIds),
  );
}

function mapHomePersonRow(row: HomePersonQueryRow): HomeBirthdayPerson {
  const linkedUserId = row.linkedUserId;
  const user =
    linkedUserId !== null && linkedUserId !== undefined
      ? {
          id: linkedUserId,
          name: row.linkedUserName ?? "",
          email: row.linkedUserEmail ?? "",
          image: row.linkedUserImage ?? null,
          birthday: row.linkedUserBirthday ?? null,
        }
      : null;

  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    email: row.email,
    image: row.image,
    phone: row.phone,
    birthday: row.birthday,
    user,
  };
}

async function queryHomePeopleRows(
  organizationId: string,
  viewer: { userId: string; isAdmin: boolean },
) {
  const visibilityCondition = viewer.isAdmin
    ? undefined
    : buildHomePeopleVisibilityCondition(organizationId, viewer.userId);

  return db
    .select({
      id: schema.person.id,
      userId: schema.person.userId,
      name: schema.person.name,
      email: schema.person.email,
      image: schema.person.image,
      phone: schema.person.phone,
      birthday: schema.person.birthday,
      linkedUserId: schema.user.id,
      linkedUserName: schema.user.name,
      linkedUserEmail: schema.user.email,
      linkedUserImage: schema.user.image,
      linkedUserBirthday: schema.user.birthday,
    })
    .from(schema.person)
    .leftJoin(schema.user, eq(schema.person.userId, schema.user.id))
    .where(
      and(
        eq(schema.person.organizationId, organizationId),
        visibilityCondition,
        or(
          isNotNull(schema.person.userId),
          isNotNull(schema.person.birthday),
          isNotNull(schema.user.birthday),
        ),
      ),
    );
}

async function organizationHasPeople(organizationId: string) {
  const rows = await db
    .select({ id: schema.person.id })
    .from(schema.person)
    .where(eq(schema.person.organizationId, organizationId))
    .limit(1);

  return rows.length > 0;
}

/**
 * Recorte leve da Home: apenas pessoas visíveis ao usuário que tenham conta
 * (para atribuição de tarefas) ou aniversário (para o cartão de aniversários),
 * sem carregar o quadro completo de pessoas/vínculos. Administradores veem
 * toda a igreja; demais perfis veem a si mesmos e colegas dos seus
 * departamentos. `hasPeople` preserva o onboarding da igreja nova.
 */
export async function getHomePeopleData(
  organizationId: string,
  viewer: { userId: string; isAdmin: boolean },
): Promise<HomePeopleData> {
  const scopeKey = viewer.isAdmin ? "admin" : `user:${viewer.userId}`;

  return remember(
    `org:${organizationId}:home-people:${scopeKey}`,
    180,
    async () => {
      const [rows, hasPeople] = await Promise.all([
        queryHomePeopleRows(organizationId, viewer),
        organizationHasPeople(organizationId),
      ]);

      const people = rows
        .map(mapHomePersonRow)
        .sort((a, b) =>
          (a.user?.name ?? a.name).localeCompare(
            b.user?.name ?? b.name,
            "pt-BR",
          ),
        );

      return {
        birthdayPeople: people.filter((person) =>
          Boolean(person.birthday ?? person.user?.birthday),
        ),
        taskMembers: people
          .filter((person) => Boolean(person.userId || person.user?.id))
          .map((person) => ({
            id: person.id,
            userId: person.userId ?? person.user?.id ?? "",
            personId: person.id,
            name: person.user?.name ?? person.name,
            email: person.email ?? person.user?.email ?? null,
          })),
        hasPeople,
      };
    },
    [`people:${organizationId}`, `departments:${organizationId}`],
  );
}

export async function getPerson(organizationId: string, personId: string) {
  return remember(
    `org:${organizationId}:person:${personId}`,
    300,
    async () => {
      const row = await db.query.person.findFirst({
        where: and(
          eq(schema.person.id, personId),
          eq(schema.person.organizationId, organizationId),
        ),
        with: { user: true },
      });
      return row ?? null;
    },
    [`people:${organizationId}`],
  );
}

export async function findPersonByEmail(organizationId: string, email: string) {
  const normalized = normalizeEmail(email);

  if (!normalized) {
    return null;
  }

  return db.query.person.findFirst({
    where: and(
      eq(schema.person.organizationId, organizationId),
      eq(schema.person.email, normalized),
    ),
    with: { user: true },
  });
}

export async function findPersonByUserId(organizationId: string, userId: string) {
  return remember(
    `org:${organizationId}:person:user:${userId}`,
    300,
    async () => {
      const row = await db.query.person.findFirst({
        where: and(
          eq(schema.person.organizationId, organizationId),
          eq(schema.person.userId, userId),
        ),
        with: { user: true },
      });
      return row ?? null;
    },
    [`people:${organizationId}`],
  );
}

export async function findOrganizationMemberByEmail(
  organizationId: string,
  email: string,
) {
  const normalized = normalizeEmail(email);

  if (!normalized) {
    return null;
  }

  const rows = await db
    .select({
      id: schema.user.id,
      name: schema.user.name,
      email: schema.user.email,
      image: schema.user.image,
      birthday: schema.user.birthday,
    })
    .from(schema.member)
    .innerJoin(schema.user, eq(schema.member.userId, schema.user.id))
    .where(
      and(
        eq(schema.member.organizationId, organizationId),
        eq(schema.user.email, normalized),
      ),
    )
    .limit(1);

  return rows[0] ?? null;
}

export async function isUserInOrganization(
  organizationId: string,
  userId: string,
) {
  const membership = await db.query.member.findFirst({
    where: and(
      eq(schema.member.organizationId, organizationId),
      eq(schema.member.userId, userId),
    ),
    columns: { id: true },
  });

  return Boolean(membership);
}
