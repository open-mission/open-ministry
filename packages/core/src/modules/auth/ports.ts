import type { OrganizationRole } from "../../shared/actor";
import type { CreateInvitationInput, OnboardingProfileInput } from "./schemas";

export interface UserRecord {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly tourCompleted: boolean;
  readonly phone: string | null;
  readonly birthday: string | null;
}

export interface MembershipRecord {
  readonly organizationId: string;
  readonly organizationName: string;
  readonly userId: string;
  readonly role: OrganizationRole;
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
  listMemberships(userId: string): Promise<readonly MembershipRecord[]>;
  getActiveOrganizationId(userId: string): Promise<string | null>;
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
