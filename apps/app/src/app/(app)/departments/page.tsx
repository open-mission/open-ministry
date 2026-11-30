import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { HandHeartIcon } from "lucide-react";

import {
  getMyAvailabilityAction,
  getMyUnavailabilitiesAction,
} from "@/app/actions/availability";
import { DomainSubtabs } from "@/components/app/domain-subtabs-server";
import { DepartmentsWorkspace } from "@/components/availability/availability-reminder-widget";
import { CreateDepartmentDialog } from "@/components/departments/create-department-dialog";
import { DepartmentCard } from "@/components/departments/department-card";
import { StandardEmptyState } from "@/components/ui/empty-state";
import { PageSkeleton } from "@/components/ui/loading-state";
import { listDepartments } from "@/lib/departments";
import { requireOrganizationContext } from "@/lib/organizations";
import { can } from "@/lib/permissions/service";

export const metadata: Metadata = {
  title: "Departamentos",
};

export default function DepartmentsPage() {
  return (
    <Suspense fallback={<DepartmentsSkeleton />}>
      <DepartmentsContent />
    </Suspense>
  );
}

async function DepartmentsContent() {
  await connection();

  const { organization, session, isAdmin } = await requireOrganizationContext();
  const [departments, canManageAvailability] = await Promise.all([
    listDepartments(organization.id),
    can("schedules", "manageOwnAvailability"),
  ]);

  const panelData = canManageAvailability
    ? await Promise.all([
        getMyAvailabilityAction(),
        getMyUnavailabilitiesAction(),
      ])
        .then(([availability, unavailabilities]) =>
          availability ? { availability, unavailabilities } : null,
        )
        .catch(() => null)
    : null;

  const participatedDepartments = departments.filter((department) =>
    department.members.some(
      (member) => member.person?.userId === session.user.id,
    ),
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <DomainSubtabs domain="pessoas" />
      <DepartmentsWorkspace
        isAdmin={isAdmin}
        canManageAvailability={canManageAvailability}
        initialPanelData={panelData}
      >
        {participatedDepartments.length === 0 ? (
          <StandardEmptyState
            icon={<HandHeartIcon className="size-6" aria-hidden="true" />}
            title="Você ainda não participa de nenhum departamento"
            description={
              isAdmin
                ? "Crie um novo ministério ou adicione seu perfil a um existente para acompanhá-lo aqui."
                : "Quando a liderança adicionar você a um ministério, ele aparecerá aqui."
            }
            primaryAction={isAdmin ? <CreateDepartmentDialog /> : undefined}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {participatedDepartments.map((department) => (
              <DepartmentCard key={department.id} department={department} />
            ))}
          </div>
        )}
      </DepartmentsWorkspace>
    </div>
  );
}

function DepartmentsSkeleton() {
  return <PageSkeleton variant="list" />;
}
