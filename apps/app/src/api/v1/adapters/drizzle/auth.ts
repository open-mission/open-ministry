import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/db";
import * as schema from "@/db/schema";
import type { AuthRepositoryPort, ClockPort, InvitationRecord, MembershipRecord } from "@openministry/core";

import { normalizeInvitationStatus, toChurchRole } from "../../helpers";

export function createDrizzleAuthRepository(
  clock: ClockPort,
  sessionToken: string | null,
): AuthRepositoryPort {
  return {
    async getUser(userId) {
      const user = await db.query.user.findFirst({ where: eq(schema.user.id, userId) });
      if (!user) return null;
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        tourCompleted: user.tourCompleted,
        phone: user.phone,
        birthday: user.birthday,
      };
    },
    async listMemberships(userId) {
      const rows = await db.query.member.findMany({
        where: eq(schema.member.userId, userId),
        with: { organization: true },
      });
      return rows.map(
        (row): MembershipRecord => ({
          organizationId: row.organizationId,
          organizationName: row.organization.name,
          userId,
          role: toChurchRole(row.role),
        }),
      );
    },
    async getActiveOrganizationId() {
      return null;
    },
    async setActiveOrganizationId(_userId, organizationId) {
      if (!sessionToken) return;
      await db
        .update(schema.session)
        .set({ activeOrganizationId: organizationId })
        .where(eq(schema.session.token, sessionToken));
    },
    async listInvitations(organizationId) {
      const rows = await db.query.invitation.findMany({
        where: eq(schema.invitation.organizationId, organizationId),
      });
      return rows.map((row) => ({
        id: row.id,
        organizationId: row.organizationId,
        organizationName: "",
        email: row.email.toLowerCase(),
        role: row.role === "admin" ? "admin" : "member",
        status: normalizeInvitationStatus(row.status) as InvitationRecord["status"],
        expiresAt: row.expiresAt,
        inviterId: row.inviterId,
        createdAt: row.createdAt,
      }));
    },
    async findInvitation(invitationId) {
      const row = await db.query.invitation.findFirst({
        where: eq(schema.invitation.id, invitationId),
      });
      if (!row) return null;
      return {
        id: row.id,
        organizationId: row.organizationId,
        organizationName: "",
        email: row.email.toLowerCase(),
        role: row.role === "admin" ? "admin" : "member",
        status: normalizeInvitationStatus(row.status) as InvitationRecord["status"],
        expiresAt: row.expiresAt,
        inviterId: row.inviterId,
        createdAt: row.createdAt,
      };
    },
    async createInvitation(input) {
      const record: InvitationRecord = {
        id: crypto.randomUUID(),
        organizationId: input.organizationId,
        organizationName: "",
        email: input.email,
        role: input.role,
        status: "pending",
        expiresAt: input.expiresAt,
        inviterId: input.inviterId,
        createdAt: clock.now(),
      };
      await db.insert(schema.invitation).values({
        id: record.id,
        organizationId: record.organizationId,
        email: record.email,
        role: record.role,
        status: record.status,
        expiresAt: record.expiresAt,
        inviterId: record.inviterId,
      });
      return record;
    },
    async updateInvitation(invitationId, patch) {
      await db
        .update(schema.invitation)
        .set({
          ...(patch.status ? { status: patch.status } : {}),
          ...(patch.expiresAt ? { expiresAt: patch.expiresAt } : {}),
        })
        .where(eq(schema.invitation.id, invitationId));
      const updated = await this.findInvitation(invitationId);
      if (!updated) throw new Error(`Invitation ${invitationId} not found.`);
      return updated;
    },
    async addMembership(input) {
      await db
        .insert(schema.member)
        .values({
          id: crypto.randomUUID(),
          organizationId: input.organizationId,
          userId: input.userId,
          role: input.role,
          createdAt: clock.now(),
        })
        .onConflictDoNothing();
    },
    async saveProfile(userId, input) {
      await db
        .update(schema.user)
        .set({ phone: input.phone, birthday: input.birthday })
        .where(eq(schema.user.id, userId));
    },
    async setTourCompleted(userId) {
      await db
        .update(schema.user)
        .set({ tourCompleted: true })
        .where(eq(schema.user.id, userId));
    },
  };
}
