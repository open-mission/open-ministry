import { collectAuditEvents, type AuditPort, type AuditEvent } from "./shared/audit";
import { systemClock, type ClockPort } from "./shared/clock";
import { InMemoryRateLimiter, type RateLimitPort } from "./shared/rate-limit";
import { createInMemoryAuthRepository } from "./modules/auth/repository";
import type {
  AuthRepositoryPort,
  InvitationRecord,
  MembershipRecord,
  UserRecord,
} from "./modules/auth/ports";
import { createInMemoryOrganizationRepository } from "./modules/organizations/repository";
import type {
  OrganizationRecord,
  OrganizationRepositoryPort,
} from "./modules/organizations/ports";
import { createInMemorySettingsRepository } from "./modules/settings/in-memory";
import type { SettingsRepositoryPort } from "./modules/settings/ports";
import { createInMemoryPermissionRepository } from "./modules/permissions/repository";
import type { PermissionRepositoryPort } from "./modules/permissions/ports";
import { createInMemoryPlatformRepository } from "./modules/platform/repository";
import { createInMemoryPeopleRepository } from "./modules/people/repository";
import type { PeopleRepositoryPort } from "./modules/people/ports";
import { createInMemoryDepartmentRepository } from "./modules/departments/repository";
import type { DepartmentRepositoryPort } from "./modules/departments/ports";
import { createInMemoryAvailabilityRepository } from "./modules/availability/repository";
import type { AvailabilityRepositoryPort } from "./modules/availability/ports";
import { createInMemoryEventRepository } from "./modules/events/repository";
import type { CalendarFeedPort, EventRepositoryPort } from "./modules/events/ports";
import type { CalendarRepositoryPort } from "./modules/calendar/ports";
import { createInMemoryScheduleRepository } from "./modules/schedules/repository";
import type { ScheduleRepositoryPort } from "./modules/schedules/ports";
import { createInMemoryPlanRepository } from "./modules/plans/repository";
import type { JobPort, PlanPdfPort, PlanRepositoryPort } from "./modules/plans/ports";
import {
  createInMemoryAttendanceRepository,
  createInMemoryRehearsalAlertsRepository,
} from "./modules/rehearsals/repository";
import type { AttendanceRepositoryPort, RehearsalAlertsPort } from "./modules/rehearsals/ports";
import { createInMemorySongRepository } from "./modules/songs/repository";
import type { LyricsSearchPort, SongRepositoryPort, SongUsagePort } from "./modules/songs/ports";
import { createInMemoryCommunicationRepository } from "./modules/communication/repository";
import type {
  CommunicationRepositoryPort,
  MailerPort,
  PushPort,
  WhatsappLogsPort,
  WhatsappPort,
  WorkflowPort,
} from "./modules/communication/ports";
import type { OfflineBundlePort } from "./modules/offline/ports";
import { createInMemoryTaskRepository } from "./modules/tasks/repository";
import type { TaskRepositoryPort } from "./modules/tasks/ports";
import { createInMemoryYouVersionPort } from "./modules/bible/repository";
import type { YouVersionPort } from "./modules/bible/ports";
import { createInMemoryJobRepository } from "./modules/jobs/repository";
import type { JobRepositoryPort } from "./modules/jobs/ports";
import { createInMemoryMediaRepository } from "./modules/media/repository";
import type { StoragePort } from "./modules/media/ports";
import type {
  ImpersonationPort,
  ImpersonationTarget,
  PlatformAuditRecord,
  PlatformOrganization,
  PlatformPlan,
  PlatformRepositoryPort,
} from "./modules/platform/ports";

export interface AppDeps {
  readonly auth: AuthRepositoryPort;
  readonly organizations: OrganizationRepositoryPort;
  readonly settings: SettingsRepositoryPort;
  readonly permissions: PermissionRepositoryPort;
  readonly platform: PlatformRepositoryPort;
  readonly people: PeopleRepositoryPort;
  readonly departments: DepartmentRepositoryPort;
  readonly availability: AvailabilityRepositoryPort;
  readonly events: EventRepositoryPort;
  readonly calendar: CalendarRepositoryPort;
  readonly calendarFeed: CalendarFeedPort;
  readonly schedules: ScheduleRepositoryPort;
  readonly plans: PlanRepositoryPort;
  readonly planPdf: PlanPdfPort;
  readonly attendance: AttendanceRepositoryPort;
  readonly rehearsalAlerts: RehearsalAlertsPort;
  readonly songs: SongRepositoryPort;
  readonly songUsage: SongUsagePort;
  readonly lyrics: LyricsSearchPort;
  readonly communication: CommunicationRepositoryPort;
  readonly whatsappLogs: WhatsappLogsPort;
  readonly offline: OfflineBundlePort;
  readonly tasks: TaskRepositoryPort;
  readonly youVersion: YouVersionPort;
  readonly jobs: JobRepositoryPort;
  readonly storage: StoragePort;
  readonly mailer: MailerPort;
  readonly whatsapp: WhatsappPort;
  readonly push: PushPort;
  readonly workflow: WorkflowPort;
  readonly pdfJobs: JobPort;
  readonly impersonation: ImpersonationPort;
  readonly clock: ClockPort;
  readonly audit: AuditPort;
  readonly rateLimiter: RateLimitPort;
}

export interface InMemorySeed {
  users?: readonly UserRecord[];
  memberships?: readonly MembershipRecord[];
  invitations?: readonly InvitationRecord[];
  organizations?: readonly OrganizationRecord[];
  platform?: {
    organizations?: readonly PlatformOrganization[];
    plans?: readonly PlatformPlan[];
    users?: readonly ImpersonationTarget[];
    audit?: readonly PlatformAuditRecord[];
  };
}

/** In-memory impersonation adapter for local/test use; production hosts inject Better Auth's admin plugin. */
export function createInMemoryImpersonation(clock: ClockPort): ImpersonationPort {
  return {
    async start() {
      return {
        sessionToken: `imp_${crypto.randomUUID()}`,
        expiresAt: new Date(clock.now().getTime() + 15 * 60 * 1000),
        cookieManagedByHost: false,
      };
    },
    async stop() {},
  };
}

export function createAppDeps(overrides: Partial<AppDeps> = {}, seed: InMemorySeed = {}): AppDeps {
  const clock = overrides.clock ?? systemClock;
  return {
    auth: overrides.auth ?? createInMemoryAuthRepository(clock, {
      users: seed.users,
      memberships: seed.memberships,
      invitations: seed.invitations,
    }),
    organizations:
      overrides.organizations ?? createInMemoryOrganizationRepository(clock, seed.organizations),
    settings: overrides.settings ?? createInMemorySettingsRepository(clock),
    permissions: overrides.permissions ?? createInMemoryPermissionRepository(clock),
    platform: overrides.platform ?? createInMemoryPlatformRepository(clock, seed.platform),
    people: overrides.people ?? createInMemoryPeopleRepository(clock),
    departments: overrides.departments ?? createInMemoryDepartmentRepository(clock),
    availability: overrides.availability ?? createInMemoryAvailabilityRepository(clock),
    events: overrides.events ?? createInMemoryEventRepository(),
    calendar:
      overrides.calendar ?? {
        async getBundle() {
          return {
            items: [],
            preferences: { weekStartsOn: 0, timezone: "America/Sao_Paulo" },
            canViewTeamAvailability: false,
          };
        },
      },
    calendarFeed: overrides.calendarFeed ?? {
      async loadByToken() {
        return null;
      },
    },
    schedules: overrides.schedules ?? createInMemoryScheduleRepository(clock),
    plans: overrides.plans ?? createInMemoryPlanRepository(clock),
    planPdf: overrides.planPdf ?? {
      async renderForEvent() {
        return null;
      },
      async renderForShareToken() {
        return null;
      },
    },
    attendance: overrides.attendance ?? createInMemoryAttendanceRepository(clock),
    rehearsalAlerts: overrides.rehearsalAlerts ?? createInMemoryRehearsalAlertsRepository(),
    songs: overrides.songs ?? createInMemorySongRepository(clock),
    songUsage: overrides.songUsage ?? {
      async listUsage() {
        return {};
      },
      async getSongUsage() {
        return {
          usage: { nextEvent: null, lastEvent: null, eventCount: 0, planItemCount: 0 },
          planItems: [],
        };
      },
    },
    lyrics: overrides.lyrics ?? {
      async search() {
        return [];
      },
      async getDetails() {
        return null;
      },
    },
    communication: overrides.communication ?? createInMemoryCommunicationRepository(clock),
    whatsappLogs: overrides.whatsappLogs ?? {
      async list() {
        return { logs: [], total: 0 };
      },
    },
    offline: overrides.offline ?? {
      async getBundle(organizationId) {
        return {
          generatedAt: clock.now().toISOString(),
          organizationId,
          myAssignments: [],
          upcomingEvents: [],
          schedules: [],
          ordersOfService: [],
          contacts: [],
        };
      },
    },
    tasks: overrides.tasks ?? createInMemoryTaskRepository(clock),
    youVersion: overrides.youVersion ?? createInMemoryYouVersionPort(),
    jobs: overrides.jobs ?? createInMemoryJobRepository(clock),
    storage: overrides.storage ?? createInMemoryMediaRepository(clock),
    mailer: overrides.mailer ?? { async send() {} },
    whatsapp: overrides.whatsapp ?? { async send() {} },
    push: overrides.push ?? { async send() {} },
    workflow: overrides.workflow ?? { async trigger() {} },
    pdfJobs: overrides.pdfJobs ?? {
      async enqueuePlanPdf() {
        return { jobId: `job-${crypto.randomUUID()}` };
      },
    },
    impersonation: overrides.impersonation ?? createInMemoryImpersonation(clock),
    clock,
    audit: overrides.audit ?? collectAuditEvents().port,
    rateLimiter: overrides.rateLimiter ?? new InMemoryRateLimiter(),
  };
}

export type { AuditEvent };
