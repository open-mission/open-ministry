import type { ClockPort } from "../../shared/clock";
import type {
  ImpersonationTarget,
  PlatformAuditRecord,
  PlatformOrganization,
  PlatformPlan,
  PlatformRepositoryPort,
  WhatsappProviderView,
} from "./ports";
import type { ListAuditLogsInput, UpdatePlanInput, WhatsappProviderInput } from "./schemas";

const maskSecret = (value: string): string =>
  value.length <= 4 ? "••••" : `••••${value.slice(-4)}`;

interface StoredWhatsappProvider extends WhatsappProviderView {
  readonly token: string;
  readonly webhookSecret: string;
}

type ImpersonationTargetSeed = Omit<ImpersonationTarget, "organizationRole"> & {
  readonly organizationRole?: ImpersonationTarget["organizationRole"];
};

export function createInMemoryPlatformRepository(
  clock: ClockPort,
  seed?: {
    organizations?: readonly PlatformOrganization[];
    plans?: readonly PlatformPlan[];
    users?: readonly ImpersonationTargetSeed[];
    audit?: readonly PlatformAuditRecord[];
  },
): PlatformRepositoryPort {
  const organizations = new Map<string, PlatformOrganization>(
    (seed?.organizations ?? []).map((item) => [item.id, { ...item }]),
  );
  const plans: readonly PlatformPlan[] = seed?.plans ?? [];
  const users = new Map<string, ImpersonationTarget>(
    (seed?.users ?? []).map((item) => [
      item.userId,
      { ...item, organizationRole: item.organizationRole ?? null },
    ]),
  );
  const audit: PlatformAuditRecord[] = (seed?.audit ?? []).map((item) => ({ ...item }));
  const providers: StoredWhatsappProvider[] = [];
  let sequence = 0;

  return {
    async listOrganizations() {
      return [...organizations.values()].map((item) => ({ ...item }));
    },
    async listPlans() {
      return plans;
    },
    async updateOrganizationPlan(input: UpdatePlanInput) {
      const organization = organizations.get(input.organizationId);
      if (!organization) throw new Error(`Organization ${input.organizationId} not found.`);
      const updated = { ...organization, planId: input.planId };
      organizations.set(organization.id, updated);
      return { ...updated };
    },
    async upsertWhatsappProvider(input: WhatsappProviderInput) {
      const token = input.instanceToken ?? "";
      const webhookSecret = input.webhookSecret ?? "";
      const provider: StoredWhatsappProvider = {
        id: `wa_${++sequence}`,
        organizationId: input.organizationId,
        instanceName: input.instanceName,
        managedByPlatform: input.managedByPlatform,
        connected: false,
        maskedToken: token ? maskSecret(token) : "••••",
        maskedWebhookSecret: webhookSecret ? maskSecret(webhookSecret) : "••••",
        token,
        webhookSecret,
      };
      providers.push(provider);
      const { token: _token, webhookSecret: _webhookSecret, ...view } = provider;
      return view;
    },
    async listWhatsappProviders(organizationId) {
      return providers
        .filter((item) => !organizationId || item.organizationId === organizationId)
        .map(({ token: _token, webhookSecret: _webhookSecret, ...view }) => view);
    },
    async revokeWhatsappInstance(instanceId) {
      const index = providers.findIndex((item) => item.id === instanceId);
      if (index >= 0) providers.splice(index, 1);
    },
    async listAuditLogs(input: ListAuditLogsInput) {
      return audit
        .filter((entry) => !input.action || entry.action === input.action)
        .filter((entry) => !input.actorUserId || entry.actorUserId === input.actorUserId)
        .slice(0, input.limit ?? 50)
        .map((entry) => ({ ...entry }));
    },
    async findUser(userId) {
      const user = users.get(userId);
      return user ? { ...user } : null;
    },
  };
}

export function recordPlatformAudit(
  events: PlatformAuditRecord[],
  input: Omit<PlatformAuditRecord, "id" | "occurredAt">,
  clock: ClockPort,
): PlatformAuditRecord {
  const event: PlatformAuditRecord = {
    ...input,
    id: `audit_${events.length + 1}`,
    occurredAt: clock.now(),
  };
  events.push(event);
  return event;
}
