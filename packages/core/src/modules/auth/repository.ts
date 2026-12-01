import type { ClockPort } from "../../shared/clock";
import type { OrganizationRole } from "../../shared/actor";
import type { AuthRepositoryPort, InvitationRecord, MembershipRecord, UserRecord } from "./ports";
import type { CreateInvitationInput, OnboardingProfileInput } from "./schemas";

/** Default in-memory adapter for tests, local harness and future DB adapters. */
export function createInMemoryAuthRepository(clock: ClockPort, seed?: {
  users?: readonly UserRecord[];
  memberships?: readonly MembershipRecord[];
  invitations?: readonly InvitationRecord[];
}): AuthRepositoryPort {
  const users = new Map<string, UserRecord>(
    (seed?.users ?? []).map((user) => [user.id, { ...user }]),
  );
  const memberships: MembershipRecord[] = (seed?.memberships ?? []).map((item) => ({ ...item }));
  const invitations: InvitationRecord[] = (seed?.invitations ?? []).map((item) => ({ ...item }));
  const activeOrganizations = new Map<string, string | null>();
  let sequence = 0;

  const findMembership = (userId: string, organizationId: string): MembershipRecord | undefined =>
    memberships.find(
      (item) => item.userId === userId && item.organizationId === organizationId,
    );

  return {
    async getUser(userId) {
      const user = users.get(userId);
      return user ? { ...user } : null;
    },
    async getProfile(userId) {
      const user = users.get(userId);
      if (!user) return null;
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        username: user.username ?? null,
        displayUsername: user.displayUsername ?? null,
        birthday: user.birthday,
        phone: user.phone,
        image: user.image ?? null,
      };
    },
    async findUserByUsername(username) {
      const match = [...users.values()].find((user) => user.username === username);
      return match ? { id: match.id } : null;
    },
    async updateProfile(userId, patch) {
      const user = users.get(userId);
      if (!user) throw new Error("User not found");
      const next = { ...user, ...patch };
      users.set(userId, next);
      return {
        id: next.id,
        name: next.name,
        email: next.email,
        username: next.username ?? null,
        displayUsername: next.displayUsername ?? null,
        birthday: next.birthday,
        phone: next.phone,
        image: next.image ?? null,
      };
    },
    async getMembershipJoinedAt(organizationId, userId) {
      const membership = memberships.find(
        (item) => item.organizationId === organizationId && item.userId === userId,
      );
      return membership?.joinedAt ?? null;
    },
    async listMemberships(userId) {
      return memberships.filter((item) => item.userId === userId).map((item) => ({ ...item }));
    },
    async getActiveOrganizationId(userId) {
      const stored = activeOrganizations.get(userId);
      if (stored) return stored;
      const userMemberships = memberships.filter((item) => item.userId === userId);
      return userMemberships.length === 1 ? userMemberships[0].organizationId : null;
    },
    async setActiveOrganizationId(userId, organizationId) {
      activeOrganizations.set(userId, organizationId);
    },
    async listInvitations(organizationId) {
      return invitations
        .filter((item) => item.organizationId === organizationId)
        .map((item) => ({ ...item }));
    },
    async findInvitation(invitationId) {
      const invitation = invitations.find((item) => item.id === invitationId);
      return invitation ? { ...invitation } : null;
    },
    async createInvitation(input: CreateInvitationInput & { inviterId: string; expiresAt: Date }) {
      sequence += 1;
      const invitation: InvitationRecord = {
        id: `inv_${sequence}`,
        organizationId: input.organizationId,
        organizationName: "",
        email: input.email,
        role: input.role,
        status: "pending",
        expiresAt: input.expiresAt,
        inviterId: input.inviterId,
        createdAt: clock.now(),
      };
      invitations.push(invitation);
      return { ...invitation };
    },
    async updateInvitation(invitationId, patch) {
      const invitation = invitations.find((item) => item.id === invitationId);
      if (!invitation) throw new Error(`Invitation ${invitationId} not found.`);
      Object.assign(invitation, patch);
      return { ...invitation };
    },
    async addMembership(input) {
      if (!findMembership(input.userId, input.organizationId)) memberships.push({ ...input });
    },
    async saveProfile(userId, input: OnboardingProfileInput) {
      const user = users.get(userId);
      if (!user) throw new Error(`User ${userId} not found.`);
      users.set(userId, { ...user, phone: input.phone, birthday: input.birthday });
    },
    async setTourCompleted(userId) {
      const user = users.get(userId);
      if (!user) throw new Error(`User ${userId} not found.`);
      users.set(userId, { ...user, tourCompleted: true });
    },
  };
}

export const roleFromInvitation = (role: "member" | "admin"): OrganizationRole => role;
