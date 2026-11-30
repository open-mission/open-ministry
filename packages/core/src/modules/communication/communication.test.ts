import { describe, expect, it } from "bun:test";
import { createActorContext } from "../../shared/actor";
import { FixedClock } from "../../shared/clock";
import { createInMemoryPermissionRepository } from "../permissions/repository";
import { assertCanSend } from "./policy";
import { createInMemoryCommunicationRepository } from "./repository";
import type { AnnouncementInput } from "./schemas";
import { announcementSchema } from "./schemas";
import type { ChannelMessage, WorkflowTrigger } from "./ports";
import { createAnnouncement } from "./use-cases/create-announcement";
import type { CommunicationDeps } from "./use-cases/types";
import { getUnreadCount } from "./use-cases/unread-count";
import { listNotifications } from "./use-cases/list-notifications";
import { markNotificationRead } from "./use-cases/mark-read";
import { markAllNotificationsRead } from "./use-cases/mark-all-read";
import { listDeliveryLogs } from "./use-cases/list-logs";
import { retryDelivery } from "./use-cases/retry-delivery";
import { createMessageTemplate } from "./use-cases/create-template";
import { listMessageTemplates } from "./use-cases/list-templates";
import { deleteMessageTemplate } from "./use-cases/delete-template";

const now = new Date("2026-11-28T10:00:00.000Z");
const admin = createActorContext({
  userId: "admin-1",
  email: "admin@church.test",
  organizationId: "org-1",
  role: "admin",
  requestId: "r1",
  authType: "session",
});
const leader = createActorContext({
  ...admin,
  userId: "leader-1",
  role: "member",
  departmentIds: ["dept-1"],
  ledDepartmentIds: ["dept-1"],
});
const member = createActorContext({
  ...admin,
  userId: "member-1",
  role: "member",
  personId: "person-member",
  departmentIds: ["dept-1"],
});
const impersonator = createActorContext({ ...admin, impersonatorId: "platform-1" });

const allChannels: AnnouncementInput = {
  title: "Aviso",
  body: "Culto domingo às 10h",
  target: "all",
  channels: {
    sendInApp: true,
    sendEmail: true,
    sendWhatsApp: true,
    sendPush: true,
  },
};

async function setup() {
  const clock = new FixedClock(now);
  const permissions = createInMemoryPermissionRepository(clock);
  const communication = createInMemoryCommunicationRepository(clock, {
    recipients: [
      { organizationId: "org-1", userId: "admin-1", personId: "person-admin", departmentIds: ["dept-1"] },
      { organizationId: "org-1", userId: "leader-1", personId: "person-leader", departmentIds: ["dept-1"] },
      { organizationId: "org-1", userId: "member-1", personId: "person-member", departmentIds: ["dept-1"] },
      { organizationId: "org-1", userId: "member-2", personId: "person-2", departmentIds: ["dept-2"] },
      { organizationId: "org-2", userId: "foreign-1", personId: "person-foreign", departmentIds: ["dept-1"] },
    ],
  });
  const sent = {
    email: [] as ChannelMessage[],
    whatsapp: [] as ChannelMessage[],
    push: [] as ChannelMessage[],
    workflow: [] as WorkflowTrigger[],
  };
  const deps: CommunicationDeps = {
    communication,
    whatsappLogs: {
      async list() {
        return { logs: [], total: 0 };
      },
    },
    permissions,
    mailer: { async send(message) { sent.email.push(message); } },
    whatsapp: { async send(message) { sent.whatsapp.push(message); } },
    push: { async send(message) { sent.push.push(message); } },
    workflow: { async trigger(trigger) { sent.workflow.push(trigger); } },
  };
  await permissions.setModuleEnabled("org-1", "announcements", true);
  return { deps, communication, sent };
}

describe("communication policy", () => {
  it("blocks impersonated senders", async () => {
    const { deps } = await setup();
    await expect(createAnnouncement(deps, impersonator, allChannels)).rejects.toThrow(/impersonat/i);
    expect(() => assertCanSend(impersonator, "all")).toThrow(/impersonat/i);
  });

  it("never lets a member send", async () => {
    const { deps } = await setup();
    await expect(createAnnouncement(deps, member, allChannels)).rejects.toThrow(
      /Only administrators or leaders/,
    );
    expect(() => assertCanSend(member, "department", "dept-1")).toThrow(
      /Only administrators or leaders/,
    );
  });

  it("restricts leaders to their own department", async () => {
    const { deps } = await setup();
    await expect(createAnnouncement(deps, leader, { ...allChannels, target: "all" })).rejects.toThrow(
      /Only administrators or leaders/,
    );
    await expect(
      createAnnouncement(deps, leader, {
        ...allChannels,
        target: "department",
        departmentId: "dept-2",
      }),
    ).rejects.toThrow(/Only administrators or leaders/);
    await expect(
      createAnnouncement(deps, leader, { ...allChannels, target: "person", personId: "person-2" }),
    ).rejects.toThrow(/You do not lead a department of this recipient/);
    // A spoofed departmentId of a led department must not widen the recipient scope.
    await expect(
      createAnnouncement(deps, leader, {
        ...allChannels,
        target: "person",
        personId: "person-2",
        departmentId: "dept-1",
      }),
    ).rejects.toThrow(/does not belong to the requested department/);
    const own = await createAnnouncement(deps, leader, {
      ...allChannels,
      target: "department",
      departmentId: "dept-1",
      channels: { sendInApp: true },
    });
    expect(own.announcement.organizationId).toBe("org-1");
    const ownPerson = await createAnnouncement(deps, leader, {
      ...allChannels,
      target: "person",
      personId: "person-member",
      channels: { sendInApp: true },
    });
    expect(ownPerson.recipientCount).toBe(1);
  });

  it("lets administrators target a person outside any department they lead", async () => {
    const { deps } = await setup();
    const result = await createAnnouncement(deps, admin, {
      ...allChannels,
      target: "person",
      personId: "person-2",
      channels: { sendInApp: true },
    });
    expect(result.recipientCount).toBe(1);
    expect(result.announcement.personId).toBe("person-2");
  });

  it("requires a department and at least one channel", () => {
    expect(() =>
      announcementSchema.parse({ title: "A", body: "B", target: "department" }),
    ).toThrow();
    expect(() =>
      announcementSchema.parse({
        title: "A",
        body: "B",
        target: "all",
        channels: { sendInApp: false },
      }),
    ).toThrow(/at least one delivery channel/i);
  });
});

describe("communication delivery", () => {
  it("calls injected channels and persists logs and inbox notifications", async () => {
    const { deps, sent } = await setup();
    const result = await createAnnouncement(deps, admin, allChannels);
    expect(sent.email).toHaveLength(1);
    expect(sent.whatsapp).toHaveLength(1);
    expect(sent.push).toHaveLength(1);
    expect(sent.email[0].recipientUserIds).toContain("member-1");
    expect(sent.workflow[0].payload.announcementId).toBe(result.announcement.id);
    expect(result.logs.map((log) => log.channel).sort()).toEqual([
      "email",
      "in_app",
      "push",
      "whatsapp",
    ]);
    expect((await listNotifications(deps, member)).items).toHaveLength(1);
    expect((await getUnreadCount(deps, member)).count).toBe(1);
  });

  it("marks notifications read and respects recipient scoping", async () => {
    const { deps, communication } = await setup();
    await createAnnouncement(deps, admin, { ...allChannels, channels: { sendInApp: true } });
    const inbox = await listNotifications(deps, member, { unreadOnly: true });
    const notificationId = inbox.items[0].id;
    await expect(
      communication.markRead("org-1", notificationId, "member-2"),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await markNotificationRead(deps, member, notificationId);
    expect((await getUnreadCount(deps, member)).count).toBe(0);
    await createAnnouncement(deps, admin, { ...allChannels, channels: { sendInApp: true } });
    expect((await markAllNotificationsRead(deps, member)).updated).toBe(1);
    expect((await getUnreadCount(deps, member)).count).toBe(0);
  });

  it("retries only WhatsApp deliveries through this endpoint", async () => {
    const { deps, sent } = await setup();
    const created = await createAnnouncement(deps, admin, {
      ...allChannels,
      channels: { sendEmail: true, sendWhatsApp: true },
    });
    const emailLog = created.logs.find((item) => item.channel === "email");
    const whatsappLog = created.logs.find((item) => item.channel === "whatsapp");
    expect(emailLog).toBeDefined();
    expect(whatsappLog).toBeDefined();
    await expect(retryDelivery(deps, leader, whatsappLog!.id)).rejects.toThrow(
      /Only church administrators/,
    );
    await expect(retryDelivery(deps, admin, emailLog!.id)).rejects.toThrow(
      /Only WhatsApp deliveries/,
    );
    const retried = await retryDelivery(deps, admin, whatsappLog!.id);
    expect(retried.channel).toBe("whatsapp");
    expect(retried.attempts).toBe(2);
    expect(sent.whatsapp).toHaveLength(2);
    expect(sent.email).toHaveLength(1);
  });
});

describe("communication tenant isolation and templates", () => {
  it("keeps org-2 out of every org-1 record", async () => {
    const { deps, communication } = await setup();
    const created = await createAnnouncement(deps, admin, {
      ...allChannels,
      target: "department",
      departmentId: "dept-1",
    });
    expect(await communication.findAnnouncement("org-2", created.announcement.id)).toBeNull();
    expect(await communication.findDeliveryLog("org-2", created.logs[0].id)).toBeNull();
    expect((await communication.listDeliveryLogs("org-2", { page: 1, limit: 10 })).items).toEqual([]);
    expect(
      (await communication.listNotifications("org-2", {
        recipientUserId: "member-1",
        page: 1,
        limit: 10,
      })).items,
    ).toEqual([]);
    expect((await communication.listTemplates("org-2", { page: 1, limit: 10 })).items).toEqual([]);
    expect(await communication.countUnread("org-2", "member-1")).toBe(0);
  });

  it("restricts templates and delivery log reads", async () => {
    const { deps } = await setup();
    await expect(listMessageTemplates(deps, member)).rejects.toThrow(/Only administrators/);
    await expect(listDeliveryLogs(deps, member)).rejects.toThrow(
      /Only church administrators can read delivery logs/,
    );
    await expect(listDeliveryLogs(deps, leader)).rejects.toThrow(
      /Only church administrators can read delivery logs/,
    );
    const created = await createAnnouncement(deps, admin, {
      ...allChannels,
      channels: { sendInApp: true },
    });
    const logs = await listDeliveryLogs(deps, admin);
    expect(logs.items.some((item) => item.announcementId === created.announcement.id)).toBe(true);
    const template = await createMessageTemplate(deps, admin, { name: "Padrao", body: "Oi" });
    expect((await listMessageTemplates(deps, leader)).items).toHaveLength(1);
    await expect(deleteMessageTemplate(deps, leader, template.id)).rejects.toThrow(
      /Only church administrators/,
    );
    await expect(deleteMessageTemplate(deps, admin, template.id)).resolves.toEqual({
      id: template.id,
    });
  });
});
