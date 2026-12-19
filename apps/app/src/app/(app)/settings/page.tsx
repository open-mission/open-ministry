import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import type {
  OrganizationPermissionSettingsData,
  OrganizationModuleSetting,
  PasskeyViewItem,
  SessionItem,
} from "@/lib/settings-view-types";
import {
  SettingsView,
  type SettingsScope,
} from "@/components/settings/settings-view";
import { PageSkeleton } from "@/components/ui/loading-state";
import { apiV1Server } from "@/lib/api-v1-server";
import {
  toChurchWhatsAppView,
  type WhatsAppIntegrationPayload,
} from "@/lib/settings-view-adapters";
import type { CalendarFeedView } from "@/lib/calendar-feed-data";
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

  type CalendarSettingsPayload = {
    preferences: { weekStartsOn: number; timezone: string };
    feeds: CalendarFeedView[];
  };
  type PermissionPayload = {
    modules: OrganizationModuleSetting[];
    policy: OrganizationPermissionSettingsData["policy"];
  };

  const [
    userRecord,
    initialSessions,
    initialPasskeys,
    people,
    departments,
    calendarSettings,
  ] = await Promise.all([
    getUserRecord(session.user.id),
    apiV1Server<SessionItem[]>("/settings/sessions").catch(() => []),
    apiV1Server<PasskeyViewItem[]>("/settings/passkeys").catch(() => []),
    listPeople(organization.id),
    listDepartments(organization.id),
    apiV1Server<CalendarSettingsPayload>("/settings/calendar").catch(() => null),
  ]);

  const [whatsapp, messageTemplates, permissionPayload] = isAdmin
    ? await Promise.all([
        apiV1Server<WhatsAppIntegrationPayload>("/settings/whatsapp").catch(
          () => null,
        ),
        getOrganizationMessageTemplates(organization.id),
        apiV1Server<PermissionPayload>("/settings/permissions").catch(
          () => null,
        ),
      ])
    : [null, [], null];

  const calendarFeeds: CalendarFeedView[] = calendarSettings?.feeds ?? [];

  const churchWhatsapp = toChurchWhatsAppView({
    organizationId: organization.id,
    whatsapp,
  });

  const permissionSettings: OrganizationPermissionSettingsData | null =
    permissionPayload
      ? { modules: permissionPayload.modules, policy: permissionPayload.policy }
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
      offlineIdentity={{
        userId: session.user.id,
        organizationId: organization.id,
        sessionId: session.session.id,
        impersonating: Boolean(session.session.impersonatedBy),
      }}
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
