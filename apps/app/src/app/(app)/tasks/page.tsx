import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { PageSkeleton } from "@/components/ui/loading-state";
import { db } from "@/db";
import { TasksView } from "@/features/tasks/components/tasks-view";
import { listTasks } from "@/features/tasks/services/tasks-service";
import { listDepartments } from "@/lib/departments";
import { requireOrganizationContext } from "@/lib/organizations";
import { can } from "@/lib/permissions/service";

export const metadata: Metadata = {
  title: "Tarefas",
  description: "Gerencie tarefas pessoais, afazeres da equipe e demandas ministeriais.",
};

export default function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; taskId?: string }>;
}) {
  return (
    <Suspense fallback={<TasksSkeleton />}>
      <TasksContent searchParams={searchParams} />
    </Suspense>
  );
}

async function TasksContent({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; taskId?: string }>;
}) {
  await connection();

  const [{ organization, session, isAdmin }, sp] = await Promise.all([
    requireOrganizationContext(),
    searchParams,
  ]);
  const userId = session.user.id;

  const initialTab =
    sp.tab === "personal" ||
    sp.tab === "delegated" ||
    sp.tab === "department" ||
    sp.tab === "all"
      ? sp.tab
      : undefined;
  const initialTaskId = typeof sp.taskId === "string" ? sp.taskId : undefined;

  const [hasAccess, canDelegateDepartment, canDelegateChurch] =
    await Promise.all([
      can("tasks", "read"),
      can("tasks", "createDepartment"),
      can("tasks", "createOrganization"),
    ]);

  if (!hasAccess) {
    return (
      <div className="mx-auto flex w-full max-w-4xl items-center justify-center py-12">
        <ErrorState
          variant="forbidden"
          title="Módulo de Tarefas desativado"
          description="O módulo de Tarefas está desativado para esta igreja. Entre em contato com a administração caso precise ativá-lo."
          primaryAction={
            <Button asChild className="min-h-11">
              <Link href="/">Voltar ao Início</Link>
            </Button>
          }
        />
      </div>
    );
  }

  // Obter departamentos da organização e mapear liderança e participação
  const departmentsData = await listDepartments(organization.id);
  const ledDepartmentIds = departmentsData
    .filter((d) => d.members.some((m) => m.isLeader && m.person?.userId === userId))
    .map((d) => d.id);
  const memberDepartmentIds = departmentsData
    .filter((d) => d.members.some((m) => m.person?.userId === userId))
    .map((d) => d.id);

  // Buscar membros com usuário para atribuição rápida
  const [tasks, membersRows] = await Promise.all([
    listTasks({
      organizationId: organization.id,
      userId,
      isAdmin,
      ledDepartmentIds,
      memberDepartmentIds,
    }),
    db.query.person.findMany({
      where: (person, { eq, isNotNull, and }) =>
        and(
          eq(person.organizationId, organization.id),
          isNotNull(person.userId),
        ),
      columns: {
        id: true,
        userId: true,
        name: true,
        email: true,
      },
      orderBy: (person, { asc }) => [asc(person.name)],
      limit: 500,
    }),
  ]);

  const members = membersRows
    .filter((m): m is typeof m & { userId: string } => Boolean(m.userId))
    .map((m) => ({
      userId: m.userId,
      personId: m.id,
      name: m.name,
      email: m.email,
    }));

  const departments = departmentsData.map((d) => ({
    id: d.id,
    name: d.name,
  }));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 min-w-0">
      <TasksView
        initialTasks={tasks}
        departments={departments}
        members={members}
        currentUserId={userId}
        isAdmin={isAdmin}
        ledDepartmentIds={ledDepartmentIds}
        memberDepartmentIds={memberDepartmentIds}
        canDelegateDepartment={canDelegateDepartment}
        canDelegateChurch={canDelegateChurch}
        initialTab={initialTab}
        initialTaskId={initialTaskId}
      />
    </div>
  );
}

function TasksSkeleton() {
  return <PageSkeleton variant="list" label="Carregando tarefas" />;
}
