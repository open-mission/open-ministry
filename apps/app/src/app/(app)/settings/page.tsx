import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { getChurchWhatsAppViewAction } from "@/app/actions/church-whatsapp";
import { getOrganizationPermissionSettingsAction } from "@/app/actions/permissions";
import {
  getUserPasskeysAction,
  getUserSessionsAction,
} from "@/app/actions/settings";
import {
  SettingsView,
  type SettingsScope,
} from "@/components/settings/settings-view";
import { PageSkeleton } from "@/components/ui/loading-state";
import { loadCalendarFeedViews } from "@/lib/calendar-feed-data";
import { listDepartments } from "@/lib/departments";
import { getOrganizationMessageTemplates } from "@/lib/message-templates-server";
import { requireOrganizationContext } from "@/lib/organizations";
import { listPeople } from "@/lib/people";
import { getUserRecord } from "@/lib/user-record";

export const metadata: Metadata = {
  title: "Configurações",
};

type SettingsSearchParams = Promise<{
  scope?: string;
  tab?: string;
}>;

export default function SettingsPage({
  searchParams,
}: {
  searchParams: SettingsSearchParams;
}) {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SettingsContent({
  searchParams,
}: {
  searchParams: SettingsSearchParams;
}) {
  await connection();

  const resolvedParams = await searchParams;
  const { organization, session, role, isAdmin } =
    await requireOrganizationContext();

  const [
    userRecord,
    initialSessions,
    initialPasskeys,
    people,
    departments,
    calendarFeeds,
  ] = await Promise.all([
    getUserRecord(session.user.id),
    getUserSessionsAction(),
    getUserPasskeysAction(),
    listPeople(organization.id),
    listDepartments(organization.id),
    loadCalendarFeedViews(),
  ]);

  const [churchWhatsapp, messageTemplates, permissionSettingsResult] = isAdmin
    ? await Promise.all([
        getChurchWhatsAppViewAction().catch(() => null),
        getOrganizationMessageTemplates(organization.id),
        getOrganizationPermissionSettingsAction(),
      ])
    : [null, [], null];

  const permissionSettings =
    permissionSettingsResult && permissionSettingsResult.ok
      ? permissionSettingsResult.data
      : null;

  const userData = {
    name: userRecord?.name ?? session.user.name,
    username: userRecord?.username ?? null,
    email: userRecord?.email ?? session.user.email,
    birthday: userRecord?.birthday ?? session.user.birthday ?? null,
    phone: userRecord?.phone ?? null,
    image: userRecord?.image ?? session.user.image ?? null,
  };

  const calendarPreferences = {
    weekStartsOn: (userRecord?.weekStartsOn === 1 ? 1 : 0) as 0 | 1,
    timezone: userRecord?.timezone || "America/Sao_Paulo",
  };

  const initialScope: SettingsScope | undefined =
    resolvedParams.scope === "church" || resolvedParams.scope === "account"
      ? resolvedParams.scope
      : undefined;

  return (
    <SettingsView
      organization={organization}
      role={role}
      isAdmin={isAdmin}
      userData={userData}
      calendarPreferences={calendarPreferences}
      calendarFeeds={calendarFeeds}
      initialSessions={initialSessions}
      initialPasskeys={initialPasskeys}
      peopleCount={people.length}
      departmentsCount={departments.length}
      churchWhatsapp={churchWhatsapp}
      messageTemplates={messageTemplates}
      permissionSettings={permissionSettings}
      initialScope={initialScope}
      initialTab={resolvedParams.tab}
    />
  );
}

function SettingsSkeleton() {
  return (
    <PageSkeleton
      variant="desktop-overview"
      label="Carregando configurações"
    />
  );
}
