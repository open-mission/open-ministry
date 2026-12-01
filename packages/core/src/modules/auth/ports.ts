import type { OrganizationRole } from "../../shared/actor";
import type { CreateInvitationInput, OnboardingProfileInput } from "./schemas";

export interface UserRecord {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly tourCompleted: boolean;
  readonly phone: string | null;
  readonly birthday: string | null;
  readonly username?: string | null;
  readonly displayUsername?: string | null;
  readonly image?: string | null;
}

export interface ProfileRecord {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly username: string | null;
  readonly displayUsername: string | null;
  readonly birthday: string | null;
  readonly phone: string | null;
  readonly image: string | null;
}

export interface MembershipRecord {
  readonly organizationId: string;
  readonly organizationName: string;
  readonly userId: string;
  readonly role: OrganizationRole;
  /** Quando o usuário entrou na igreja, quando o adaptador souber. */
  readonly joinedAt?: Date;
}

export interface InvitationRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly organizationName: string;
  readonly email: string;
  readonly role: "member" | "admin";
  readonly status: "pending" | "accepted" | "canceled" | "expired";
  readonly expiresAt: Date;
  readonly inviterId: string;
  readonly createdAt: Date;
}

export interface AuthRepositoryPort {
  getUser(userId: string): Promise<UserRecord | null>;
  getProfile(userId: string): Promise<ProfileRecord | null>;
  findUserByUsername(username: string): Promise<{ readonly id: string } | null>;
  updateProfile(
    userId: string,
    patch: Partial<Omit<ProfileRecord, "id" | "email">>,
  ): Promise<ProfileRecord>;
  listMemberships(userId: string): Promise<readonly MembershipRecord[]>;
  getActiveOrganizationId(userId: string): Promise<string | null>;
  getMembershipJoinedAt(organizationId: string, userId: string): Promise<Date | null>;
  setActiveOrganizationId(userId: string, organizationId: string | null): Promise<void>;
  listInvitations(organizationId: string): Promise<readonly InvitationRecord[]>;
  findInvitation(invitationId: string): Promise<InvitationRecord | null>;
  createInvitation(input: CreateInvitationInput & { inviterId: string; expiresAt: Date }): Promise<InvitationRecord>;
  updateInvitation(
    invitationId: string,
    patch: Partial<Pick<InvitationRecord, "status" | "expiresAt">>,
  ): Promise<InvitationRecord>;
  addMembership(input: MembershipRecord): Promise<void>;
  saveProfile(userId: string, input: OnboardingProfileInput): Promise<void>;
  setTourCompleted(userId: string): Promise<void>;
}
