import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { DomainSubtabs } from "@/components/app/domain-subtabs-server";

import { CakeIcon, SparklesIcon, UsersIcon } from "lucide-react";

import { BirthdaysTabPanel } from "@/components/birthdays/birthdays-tab-panel";
import { FelicitometroDashboard } from "@/components/felicitometro/felicitometro-dashboard";
import { PendingInvitations } from "@/components/members/pending-invitations";
import { CreatePersonDialog } from "@/components/people/create-person-dialog";
import { PeopleTable } from "@/components/people/people-table";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { PageSkeleton } from "@/components/ui/loading-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getPersonMemberships } from "@/lib/agenda";
import { getDepartmentTerminology, parseChurchMetadata } from "@/lib/church";
import { listUserLeaderDepartments } from "@/lib/departments";
import { getOrganizationMoodOverview } from "@/lib/felicitometro";
import { isExpired } from "@/lib/format";
import { requireOrganizationContext } from "@/lib/organizations";
import {
  ensurePersonForUser,
  findPersonByUserId,
  listPeople,
} from "@/lib/people";

export const metadata: Metadata = {
  title: "Pessoas",
};

export default function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <Suspense fallback={<MembersSkeleton />}>
      <MembersContent searchParams={searchParams} />
    </Suspense>
  );
}

async function MembersContent({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await connection();
  const { tab } = await searchParams;

  const { organization, isAdmin, session } =
    await requireOrganizationContext();

  const moodOverviewPromise = isAdmin
    ? getOrganizationMoodOverview({
        organizationId: organization.id,
        viewerUserId: session.user.id,
        isAdmin: true,
      })
    : null;

  const [initialPeople, leaderDepartments] = await Promise.all([
    listPeople(organization.id),
    isAdmin
      ? Promise.resolve([])
      : listUserLeaderDepartments(organization.id, session.user.id),
  ]);

  let allPeople = initialPeople;

  // Auto-link any organization member who does not have a linked person record yet
  const linkedUserIds = new Set(
    allPeople
      .map((person) => person.userId)
      .filter((userId): userId is string => Boolean(userId)),
  );
  const unlinkedMembers = organization.members.filter(
    (member) => !linkedUserIds.has(member.userId),
  );

  if (unlinkedMembers.length > 0) {
    let synced = false;
    for (const member of unlinkedMembers) {
      await ensurePersonForUser(organization.id, {
        id: member.userId,
        name: member.user.name,
        email: member.user.email,
        image: member.user.image,
        birthday: member.user.birthday,
      });
      synced = true;
    }
    if (synced) {
      allPeople = await listPeople(organization.id);
    }
  }

  const churchMeta = parseChurchMetadata(organization.metadata);
  const terminology = getDepartmentTerminology(churchMeta);

  let people = allPeople;

  if (!isAdmin) {
    const currentPerson =
      allPeople.find((person) => person.userId === session.user.id) ??
      (await findPersonByUserId(organization.id, session.user.id));

    const userDepartmentIds = new Set<string>();

    if (currentPerson) {
      if (
        "memberships" in currentPerson &&
        Array.isArray(currentPerson.memberships)
      ) {
        for (const m of currentPerson.memberships) {
          userDepartmentIds.add(m.departmentId);
        }
      } else {
        const memberships = await getPersonMemberships(currentPerson.id);
        for (const m of memberships) {
          userDepartmentIds.add(m.departmentId);
        }
      }
    }

    for (const ld of leaderDepartments) {
      userDepartmentIds.add(ld.id);
    }

    people = allPeople.filter(
      (person) =>
        person.id === currentPerson?.id ||
        person.userId === session.user.id ||
        person.memberships.some((m) => userDepartmentIds.has(m.departmentId)),
    );
  }

  const canViewFelicitometro = isAdmin || leaderDepartments.length > 0;

  // Nunca expõe a aba ou qualquer dado pastoral do Felicitômetro a
  // voluntários sem permissão de liderança.
  if (!canViewFelicitometro && tab === "felicitometro") {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
        <DomainSubtabs domain="pessoas" />
        <ErrorState
          variant="forbidden"
          primaryAction={
            <Button asChild>
              <Link href="/members">Voltar para Pessoas</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const activeTab: "list" | "birthdays" | "felicitometro" =
    tab === "birthdays"
      ? "birthdays"
      : tab === "felicitometro" && canViewFelicitometro
        ? "felicitometro"
        : "list";

  const moodOverview = isAdmin
    ? await moodOverviewPromise
    : canViewFelicitometro
      ? await getOrganizationMoodOverview({
          organizationId: organization.id,
          viewerUserId: session.user.id,
          isAdmin: false,
        })
      : null;

  const roleByUserId = Object.fromEntries(
    organization.members.map((member) => [
      member.userId,
      member.role,
    ]),
  );
  const currentLinkedUserIds = new Set(
    people
      .map((person) => person.userId)
      .filter((userId): userId is string => Boolean(userId)),
  );
  const linkableMembers = organization.members
    .filter((member) => !currentLinkedUserIds.has(member.userId))
    .map((member) => ({
      id: member.userId,
      name: member.user.name,
      email: member.user.email,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const pendingInvitationEmails = new Set(
    organization.invitations
      .filter((inv) => inv.status === "pending" && !isExpired(inv.expiresAt))
      .map((inv) => inv.email.toLowerCase()),
  );

  const careByPersonId: Record<
    string,
    { needsPrayer: boolean; needsTalk: boolean; date: string }
  > = {};

  if (moodOverview?.recentCareRequests) {
    for (const care of moodOverview.recentCareRequests) {
      if (!careByPersonId[care.personId]) {
        careByPersonId[care.personId] = {
          needsPrayer: care.needsPrayer,
          needsTalk: care.needsTalk,
          date: care.date,
        };
      } else {
        if (care.needsPrayer) careByPersonId[care.personId].needsPrayer = true;
        if (care.needsTalk) careByPersonId[care.personId].needsTalk = true;
      }
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <DomainSubtabs domain="pessoas" />
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <h1 className="font-heading text-3xl sm:text-4xl leading-none tracking-tight">
            Pessoas e Voluntários
          </h1>
          <p className="text-sm text-muted-foreground">
            Membros e voluntários que servem e participam da comunidade.
          </p>
        </div>
        {isAdmin ? (
          <div className="flex items-center gap-2">
            <CreatePersonDialog />
          </div>
        ) : null}
      </header>

      <Tabs defaultValue={activeTab} className="w-full space-y-6">
        <TabsList
          className={`grid h-11 max-w-md rounded-xl bg-muted/60 p-1 ${
            canViewFelicitometro ? "grid-cols-3" : "grid-cols-2"
          }`}
        >
          <TabsTrigger
            value="list"
            className="h-full gap-2 text-xs font-medium sm:text-sm"
          >
            <UsersIcon className="size-4" />
            Pessoas ({people.length})
          </TabsTrigger>
          <TabsTrigger
            value="birthdays"
            className="h-full gap-2 text-xs font-medium sm:text-sm"
          >
            <CakeIcon className="size-4" />
            Aniversariantes
          </TabsTrigger>
          {canViewFelicitometro ? (
            <TabsTrigger
              value="felicitometro"
              className="relative h-full gap-2 text-xs font-medium sm:text-sm"
            >
              <SparklesIcon className="size-4" />
              Felicitômetro
              {moodOverview &&
              (moodOverview.prayerRequestsCount > 0 ||
                moodOverview.talkRequestsCount > 0) ? (
                <span
                  className="flex size-2 rounded-full bg-amber-500"
                  aria-label="Há novos pedidos de acolhimento"
                />
              ) : null}
            </TabsTrigger>
          ) : null}
        </TabsList>

        <TabsContent value="list" className="space-y-8">
          <PeopleTable
            people={people}
            roleByUserId={roleByUserId}
            linkableMembers={linkableMembers}
            isAdmin={isAdmin}
            currentUserId={session.user.id}
            terminology={terminology}
            pendingInvitationEmails={pendingInvitationEmails}
            careByPersonId={careByPersonId}
          />

          {isAdmin ? (
            <PendingInvitations invitations={organization.invitations} />
          ) : null}
        </TabsContent>

        <TabsContent value="birthdays" className="space-y-6">
          <BirthdaysTabPanel
            people={people}
            isAdmin={isAdmin}
            ownBirthday={session.user.birthday ?? null}
          />
        </TabsContent>

        {canViewFelicitometro && moodOverview ? (
          <TabsContent value="felicitometro" className="space-y-6">
            <FelicitometroDashboard overview={moodOverview} />
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
}

function MembersSkeleton() {
  return <PageSkeleton variant="list" />;
}
