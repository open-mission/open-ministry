import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowLeftIcon, CrownIcon, MegaphoneIcon } from "lucide-react";

import { DeleteDepartmentButton } from "@/components/departments/delete-department-button";
import { DepartmentModulesSection } from "@/components/departments/department-modules-section";
import { DepartmentPermissionsSection } from "@/components/departments/department-permissions-section";
import { DepartmentSectionTabs } from "@/components/departments/department-section-tabs";
import { EditDepartmentDialog } from "@/components/departments/edit-department-dialog";
import { FunctionsSection } from "@/components/departments/functions-section";
import { PeopleSection } from "@/components/departments/people-section";
import { AnnouncementDialog } from "@/components/notifications/announcement-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/ui/loading-state";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import type { DepartmentGrantViewItem } from "@/lib/settings-view-types";
import { RehearsalsTab } from "@/features/rehearsals/components/rehearsals-tab";
import {
  getOrSeedDepartmentAlertRules,
  listDepartmentRehearsals,
} from "@/features/rehearsals/services/rehearsals-service";
import { apiV1Server } from "@/lib/api-v1-server";
import { getDepartmentAccess } from "@/lib/departments";
import { getOrganizationEvolutionConfig } from "@/lib/notification-service";
import { requireOrganizationContext } from "@/lib/organizations";
import { MODULE_KEYS } from "@/lib/permissions/catalog";
import {
  can,
  isOrganizationModuleEnabled,
} from "@/lib/permissions/service";
import { listSongs } from "@/lib/songs";
import {
  listPeople,
  personDisplayEmail,
  personDisplayName,
} from "@/lib/people";

export const metadata: Metadata = {
  title: "Departamento",
};

export default function DepartmentPage({
  params,
}: {
  params: Promise<{ departmentId: string }>;
}) {
  return (
    <Suspense fallback={<DepartmentSkeleton />}>
      <DepartmentContent params={params} />
    </Suspense>
  );
}

async function DepartmentContent({
  params,
}: {
  params: Promise<{ departmentId: string }>;
}) {
  await connection();

  const { departmentId } = await params;
  const context = await requireOrganizationContext();
  const [access, people, evolutionResult, grantsResult, ...moduleAvailabilities] =
    await Promise.all([
      getDepartmentAccess(
        context.organization.id,
        departmentId,
        context.session.user.id,
        context.isAdmin,
      ),
      listPeople(context.organization.id),
      getOrganizationEvolutionConfig(context.organization.id),
      apiV1Server<DepartmentGrantApiItem[]>(
        `/departments/${departmentId}/permissions`,
      ).catch(() => [] as DepartmentGrantApiItem[]),
      ...MODULE_KEYS.map((key) =>
        isOrganizationModuleEnabled(context.organization.id, key),
      ),
    ]);

  if (!access) {
    notFound();
  }

  const churchModuleAvailability: Record<string, boolean> = {};
  MODULE_KEYS.forEach((key, index) => {
    churchModuleAvailability[key] = moduleAvailabilities[index];
  });

  const grantedByNames = new Map(
    people
      .filter((item) => item.userId)
      .map((item) => [item.userId as string, personDisplayName(item)] as const),
  );

  const { department } = access;
  const leaders = department.members.filter((member) => member.isLeader);
  const assignedIds = new Set(
    department.members.map((member) => member.personId),
  );
  const availableMembers = people
    .filter((person) => !assignedIds.has(person.id))
    .map((person) => ({
      id: person.id,
      name: personDisplayName(person),
      email: personDisplayEmail(person),
      hasAccount: Boolean(person.userId),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  // O módulo de ensaios só aparece quando está ativo no departamento e
  // habilitado para a igreja. A leitura ainda depende da permissão do usuário.
  const rehearsalsModuleActive = (department.modules ?? []).some(
    (module) => module.moduleKey === "rehearsals",
  );
  const rehearsalsModuleAvailable =
    rehearsalsModuleActive && Boolean(churchModuleAvailability.rehearsals);

  const [
    canReadRehearsals,
    canCreateRehearsal,
    canUpdateRehearsal,
    canDeleteRehearsal,
    canManageRehearsalAlerts,
  ] = rehearsalsModuleAvailable
    ? await Promise.all([
        can("rehearsals", "read", { departmentId: department.id }),
        can("rehearsals", "createRehearsal", { departmentId: department.id }),
        can("rehearsals", "updateRehearsal", { departmentId: department.id }),
        can("rehearsals", "deleteRehearsal", { departmentId: department.id }),
        can("rehearsals", "manageAlerts", { departmentId: department.id }),
      ])
    : [false, false, false, false, false];

  const showRehearsalsTab = rehearsalsModuleAvailable && canReadRehearsals;

  const rehearsalBundle = showRehearsalsTab
    ? await Promise.all([
        listDepartmentRehearsals(context.organization.id, department.id),
        getOrSeedDepartmentAlertRules(context.organization.id, department.id),
        listSongs(context.organization.id),
      ]).then(([rehearsals, alertRules, songs]) => ({
        rehearsals,
        alertRules,
        songs: songs.map((song) => ({
          id: song.id,
          title: song.title,
          artist: song.artist,
          tone: song.tone,
          collection: song.collection,
          tags: song.tags,
        })),
      }))
    : null;

  return (
    <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-8">
      <div>
        <Link
          href="/departments"
          prefetch={true}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeftIcon className="size-4" />
          Departamentos
        </Link>
      </div>

      <header className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-2xl space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-4xl leading-none tracking-tight">
              {department.name}
            </h1>
            {access.isLeader && !context.isAdmin ? (
              <Badge variant="secondary" className="font-normal">
                Você lidera este departamento
              </Badge>
            ) : null}
          </div>

          <p className="text-sm leading-relaxed text-muted-foreground">
            {department.description ?? "Sem descrição por enquanto."}
          </p>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
            <span>
              {department.members.length === 1
                ? "1 pessoa"
                : `${department.members.length} pessoas`}
            </span>
            <span aria-hidden className="text-border">
              ·
            </span>
            <span>
              {department.functions.length === 1
                ? "1 função"
                : `${department.functions.length} funções`}
            </span>
            <span aria-hidden className="text-border">
              ·
            </span>
            {leaders.length === 0 ? (
              <span>Sem líder definido</span>
            ) : (
              <span className="inline-flex flex-wrap items-center gap-2">
                {leaders.map((leader) => (
                  <span
                    key={leader.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-accent/60 px-2.5 py-0.5 font-medium text-accent-foreground"
                  >
                    <CrownIcon className="size-3" />
                    {personDisplayName(leader.person)}
                  </span>
                ))}
              </span>
            )}
          </div>
        </div>

        {access.canManage ? (
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <AnnouncementDialog
              departments={[{ id: department.id, name: department.name }]}
              people={department.members
                .filter((m) => m.person?.userId !== context.session.user.id)
                .map((m) => ({
                  id: m.person.id,
                  name: personDisplayName(m.person),
                  phone: m.person.phone,
                  hasAccount: Boolean(m.person.userId),
                  departmentNames: [department.name],
                }))}
              defaultDepartmentId={department.id}
              isWhatsAppConfigured={Boolean(evolutionResult.config)}
              trigger={
                <Button variant="outline" size="sm" className="h-9 max-sm:h-10">
                  <MegaphoneIcon data-icon="inline-start" />
                  Enviar aviso
                </Button>
              }
            />
            <EditDepartmentDialog department={department} />
            {access.canManageLeaders ? (
              <DeleteDepartmentButton
                departmentId={department.id}
                departmentName={department.name}
              />
            ) : null}
          </div>
        ) : null}
      </header>

      <Tabs defaultValue="team" className="min-w-0 gap-5">
        <DepartmentSectionTabs
          showRehearsals={Boolean(showRehearsalsTab && rehearsalBundle)}
        />

        <TabsContent
          value="team"
          forceMount
          className="grid min-w-0 gap-4 data-[state=inactive]:hidden lg:grid-cols-[1.25fr_0.75fr]"
        >
          <PeopleSection
            department={department}
            availableMembers={availableMembers}
            canManage={access.canManage}
            canManageLeaders={access.canManageLeaders}
            canViewExperience={access.canViewExperience}
          />
          <FunctionsSection
            department={department}
            canManage={access.canManage}
          />
        </TabsContent>

        <TabsContent
          value="settings"
          forceMount
          className="min-w-0 space-y-4 data-[state=inactive]:hidden"
        >
          <DepartmentModulesSection
            departmentId={department.id}
            activeModuleKeys={(department.modules ?? []).map((m) => m.moduleKey)}
            churchModuleAvailability={churchModuleAvailability}
            canManage={access.canManage}
          />

          <DepartmentPermissionsSection
            departmentId={department.id}
            departmentName={department.name}
            members={department.members}
            initialGrants={grantsResult.map((grant) =>
              toDepartmentGrantViewItem(grant, grantedByNames)
            )}
            canManage={access.canManage}
          />
        </TabsContent>

        {showRehearsalsTab && rehearsalBundle ? (
          <TabsContent
            value="rehearsals"
            forceMount
            className="min-w-0 data-[state=inactive]:hidden"
          >
            <RehearsalsTab
              departmentId={department.id}
              departmentName={department.name}
              rehearsals={rehearsalBundle.rehearsals}
              songs={rehearsalBundle.songs}
              alertRules={rehearsalBundle.alertRules}
              canCreate={canCreateRehearsal}
              canUpdate={canUpdateRehearsal}
              canDelete={canDeleteRehearsal}
              canManageAlerts={canManageRehearsalAlerts}
            />
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
}

function DepartmentSkeleton() {
  return <PageSkeleton variant="detail" />;
}

type DepartmentGrantApiItem = {
  id: string;
  departmentId: string;
  granteeUserId: string;
  granteeName: string;
  granteeEmail: string;
  moduleKey: string;
  action: string;
  grantedByUserId: string;
  createdAt: string;
};

/**
 * A v1 devolve `grantedByUserId`; resolvemos o nome pela lista de pessoas e
 * caímos em "Líder" quando a pessoa não está visível, igual à action antiga.
 */
function toDepartmentGrantViewItem(
  grant: DepartmentGrantApiItem,
  names: Map<string, string>,
): DepartmentGrantViewItem {
  return {
    id: grant.id,
    departmentId: grant.departmentId,
    granteeUserId: grant.granteeUserId,
    granteeName: grant.granteeName,
    granteeEmail: grant.granteeEmail,
    moduleKey: grant.moduleKey as DepartmentGrantViewItem["moduleKey"],
    action: grant.action,
    grantedByUserId: grant.grantedByUserId,
    grantedByName:
      names.get(grant.grantedByUserId) ?? "Líder",
    createdAt: new Date(grant.createdAt),
  };
}
