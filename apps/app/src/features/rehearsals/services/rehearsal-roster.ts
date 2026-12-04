import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";

export type RehearsalRosterEntry = {
  personId: string;
  name: string;
  avatarUrl: string | null;
  /** Função no departamento, ou "Líder" quando não há função cadastrada. */
  functionLabel: string;
  isLeader: boolean;
  /** Permite destacar a linha do próprio usuário logado. */
  userId: string | null;
};

/**
 * Quem entra no cartão "Presença da Banda" (quadros D.6 e 1.14).
 *
 * O ensaio não tem escalação própria — pertence a um departamento. Então a
 * lista de pessoas do cartão é o quadro de membros desse departamento, com a
 * primeira função cadastrada de cada um. A presença em si vem do endpoint
 * `/rehearsals/{id}/attendance`; aqui só se monta o roster.
 */
export async function listRehearsalRoster(
  organizationId: string,
  departmentId: string,
): Promise<RehearsalRosterEntry[]> {
  const members = await db.query.departmentMember.findMany({
    where: eq(schema.departmentMember.departmentId, departmentId),
    with: {
      person: {
        columns: {
          id: true,
          name: true,
          image: true,
          userId: true,
          organizationId: true,
        },
        with: {
          user: { columns: { image: true } },
        },
      },
      assignments: {
        with: {
          function: { columns: { name: true } },
        },
      },
    },
  });

  return members
    .filter((member) => member.person?.organizationId === organizationId)
    .map((member) => {
      const functionName = member.assignments
        .map((assignment) => assignment.function?.name)
        .filter((name): name is string => Boolean(name))
        .sort((a, b) => a.localeCompare(b, "pt-BR"))[0];

      const isLeader = member.isLeader;
      const functionLabel =
        functionName ?? (isLeader ? "Líder do departamento" : "Membro");

      return {
        personId: member.person.id,
        name: member.person.name,
        avatarUrl: member.person.user?.image ?? member.person.image ?? null,
        functionLabel,
        isLeader,
        userId: member.person.userId,
      };
    })
    .sort((a, b) => {
      if (a.isLeader !== b.isLeader) return a.isLeader ? -1 : 1;
      return a.name.localeCompare(b.name, "pt-BR");
    });
}
