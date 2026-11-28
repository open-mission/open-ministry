import type { ListAuditLogsInput, UpdatePlanInput, WhatsappProviderInput } from "./schemas";

export interface PlatformOrganization {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly planId: string | null;
  readonly memberCount: number;
  readonly createdAt: Date;
}

export interface PlatformPlan {
  readonly id: string;
  readonly name: string;
  readonly features: Readonly<Record<string, unknown>>;
}

export interface WhatsappProviderView {
  readonly id: string;
  readonly organizationId: string;
  readonly instanceName: string;
  readonly managedByPlatform: boolean;
  readonly connected: boolean;
  readonly maskedToken: string;
}

export interface PlatformAuditRecord {
  readonly id: string;
  readonly actorUserId: string;
  readonly actorEmail: string;
  readonly action: string;
  readonly targetType: string;
  readonly targetId: string;
  readonly summary: string;
  readonly occurredAt: Date;
}

export interface ImpersonationTarget {
  readonly userId: string;
  readonly email: string;
  readonly name: string;
  readonly isSuperAdmin: boolean;
  readonly isBootstrap: boolean;
  readonly organizationIds: readonly string[];
}

/** Injected by the host (Better Auth admin plugin today, another STS later). */
export interface ImpersonationPort {
  start(input: {
    actorUserId: string;
    targetUserId: string;
    activeOrganizationId: string | null;
  }): Promise<{ sessionToken: string; expiresAt: Date }>;
  stop(actorUserId: string): Promise<void>;
}

export interface PlatformRepositoryPort {
  listOrganizations(): Promise<readonly PlatformOrganization[]>;
  listPlans(): Promise<readonly PlatformPlan[]>;
  updateOrganizationPlan(input: UpdatePlanInput): Promise<PlatformOrganization>;
  upsertWhatsappProvider(input: WhatsappProviderInput): Promise<WhatsappProviderView>;
  listWhatsappProviders(organizationId?: string): Promise<readonly WhatsappProviderView[]>;
  revokeWhatsappInstance(instanceId: string): Promise<void>;
  listAuditLogs(input: ListAuditLogsInput): Promise<readonly PlatformAuditRecord[]>;
  findUser(userId: string): Promise<ImpersonationTarget | null>;
}
