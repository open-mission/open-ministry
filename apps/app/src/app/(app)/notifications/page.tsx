import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { BellIcon } from "lucide-react";

import { PageInfo } from "@/components/app/page-info";
import { AnnouncementDialog } from "@/components/notifications/announcement-dialog";
import { MarkAllReadButton } from "@/components/notifications/mark-all-read-button";
import { NotificationRow } from "@/components/notifications/notification-row";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { StandardEmptyState } from "@/components/ui/empty-state";
import { PageSkeleton } from "@/components/ui/loading-state";
import { listDepartments, listUserLeaderDepartments } from "@/lib/departments";
import { formatDateTime } from "@/lib/format";
import {
  countUnreadNotifications,
  listNotifications,
} from "@/lib/notifications";
import { getOrganizationEvolutionConfig } from "@/lib/notification-service";
import { listPeople, personDisplayName } from "@/lib/people";
import { requireOrganizationContext } from "@/lib/organizations";
import { can, isOrganizationModuleEnabled } from "@/lib/permissions/service";

export const metadata: Metadata = {
  title: "Notificações",
};

export default function NotificationsPage() {
  return (
    <Suspense fallback={<NotificationsSkeleton />}>
      <NotificationsContent />
    </Suspense>
  );
}

async function NotificationsContent() {
  await connection();

  const { organization, session, isAdmin } =
    await requireOrganizationContext();
  const [
    notifications,
    unreadCount,
    leaderDepartments,
    allDepartments,
    people,
    evolutionResult,
    isAnnouncementsActive,
    canBroadcastAll,
  ] = await Promise.all([
    listNotifications(organization.id, session.user.id, 50),
    countUnreadNotifications(organization.id, session.user.id),
    listUserLeaderDepartments(organization.id, session.user.id),
    isAdmin ? listDepartments(organization.id) : Promise.resolve([]),
    listPeople(organization.id),
    getOrganizationEvolutionConfig(organization.id),
    isOrganizationModuleEnabled(organization.id, "announcements"),
    can("announcements", "sendAll"),
  ]);

  const canSendAnnouncement =
    isAnnouncementsActive && (canBroadcastAll || leaderDepartments.length > 0);
  const availableDepartments = isAdmin ? allDepartments : leaderDepartments;

  const ledDeptIds = new Set(leaderDepartments.map((d) => d.id));
  const availablePeople = people
    .filter((person) => person.userId !== session.user.id)
    .filter((person) => {
      if (isAdmin) return true;
      return person.memberships.some((m) => ledDeptIds.has(m.departmentId));
    })
    .map((person) => ({
      id: person.id,
      name: personDisplayName(person),
      phone: person.phone,
      hasAccount: Boolean(person.userId),
      departmentNames: person.memberships.map((m) => m.department.name),
    }));

  const unread = notifications.filter(
    (notification) => !notification.readAt,
  );
  const read = notifications.filter(
    (notification) => notification.readAt,
  );
  const departmentOptions = availableDepartments.map((department) => ({
    id: department.id,
    name: department.name,
  }));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-heading text-4xl leading-none tracking-tight">
            Notificações
          </h1>
          <Badge variant="outline" className="font-normal">
            {unreadCount}
          </Badge>
          <PageInfo
            title="Notificações"
            description={
              <>
                Avisos de escalas e mensagens da liderança de{" "}
                <span className="font-medium text-foreground">
                  {organization.name}
                </span>
                .
              </>
            }
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unreadCount > 0 ? <MarkAllReadButton /> : null}
          {canSendAnnouncement ? (
            <AnnouncementDialog
              departments={departmentOptions}
              people={availablePeople}
              canBroadcastAll={canBroadcastAll}
              isWhatsAppConfigured={Boolean(evolutionResult.config)}
            />
          ) : null}
        </div>
      </header>

      {notifications.length === 0 ? (
        <StandardEmptyState
          variant="first-time"
          icon={<BellIcon className="size-6" aria-hidden="true" />}
          title="Nenhuma notificação ainda"
          description="Quando você for escalado ou receber um aviso da liderança, a mensagem aparece aqui."
        />
      ) : (
        <>
          {unread.length > 0 ? (
            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle className="font-heading text-xl tracking-tight">
                  Não lidas
                </CardTitle>
                <CardDescription>
                  {unreadCount === 1
                    ? "1 notificação esperando você."
                    : `${unreadCount} notificações esperando você.`}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <ul className="divide-y">
                  {unread.map((notification) => (
                    <NotificationRow
                      key={notification.id}
                      notification={{
                        id: notification.id,
                        type: notification.type,
                        title: notification.title,
                        body: notification.body,
                        href: notification.href,
                        read: false,
                        createdAtLabel: formatDateTime(
                          notification.createdAt,
                        ),
                      }}
                    />
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          {read.length > 0 ? (
            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle className="font-heading text-xl tracking-tight">
                  Anteriores
                </CardTitle>
                <CardDescription>
                  As notificações que você já leu.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <ul className="divide-y">
                  {read.map((notification) => (
                    <NotificationRow
                      key={notification.id}
                      notification={{
                        id: notification.id,
                        type: notification.type,
                        title: notification.title,
                        body: notification.body,
                        href: notification.href,
                        read: true,
                        createdAtLabel: formatDateTime(
                          notification.createdAt,
                        ),
                      }}
                    />
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
        </>
      )}
    </div>
  );
}

function NotificationsSkeleton() {
  return <PageSkeleton variant="list" label="Carregando notificações" />;
}
