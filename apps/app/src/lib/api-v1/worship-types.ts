/* -------------------------------------------------------------------------- */
/*                                   Events                                   */
/* -------------------------------------------------------------------------- */

export type V1EventKind = "service" | "event" | "rehearsal";

export type V1EventRecurrence =
  | "none"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "monthly_nth_weekday"
  | "custom";

export type V1EventScope = "single" | "series";

export type V1Event = {
  id: string;
  organizationId: string;
  seriesId: string | null;
  title: string;
  description: string | null;
  kind: V1EventKind;
  location: string | null;
  startsAt: string;
  endsAt: string;
  recurrence: V1EventRecurrence;
  recurrenceInterval: number;
  recurrenceEndsAt: string | null;
  isOverride: boolean;
  isPublicShareEnabled: boolean;
  publicShareToken: string | null;
  publicShareAllowPdf: boolean;
  publicShareUpdatedAt: string | null;
  departmentIds: string[];
};

export type V1ListEventsParams = {
  from?: string;
  to?: string;
  kind?: V1EventKind;
  departmentId?: string;
  page?: number;
  limit?: number;
};

export type V1EventInput = {
  title: string;
  description?: string;
  kind?: V1EventKind;
  location?: string;
  startsAt: string;
  endsAt: string;
  recurrence?: V1EventRecurrence;
  recurrenceInterval?: number;
  recurrenceEndsAt?: string;
  departmentIds?: string[];
};

export type V1UpdateEventInput = Partial<V1EventInput>;

export type V1DeleteEventResult = { id: string; scope: V1EventScope };

/* -------------------------------------------------------------------------- */
/*                                 Schedules                                  */
/* -------------------------------------------------------------------------- */

export type V1AssignmentStatus = "confirmed" | "declined";

export type V1AssignmentResponse = {
  assignmentId: string;
  personId: string;
  status: V1AssignmentStatus;
  note: string | null;
  respondedAt: string;
};

export type V1SubstitutionStatus = "pending" | "accepted" | "declined" | "canceled";

export type V1SubstitutionRequest = {
  id: string;
  organizationId: string;
  assignmentId: string;
  requestedByUserId: string;
  candidatePersonId: string | null;
  status: V1SubstitutionStatus;
  responseNote: string | null;
};

export type V1Assignment = {
  id: string;
  organizationId: string;
  eventId: string;
  departmentId: string;
  functionId: string;
  personId: string;
  createdAt: string;
  response: V1AssignmentResponse | null;
  substitution: V1SubstitutionRequest | null;
};

export type V1Schedule = { assignments: V1Assignment[] };

export type V1MonthlyGridEntry = {
  eventId: string;
  title: string;
  startsAt: string;
  assignments: Array<{
    id: string;
    departmentId: string;
    functionId: string;
    personId: string;
  }>;
};

export type V1AssignInput = {
  eventId: string;
  departmentId: string;
  functionId: string;
  personId: string;
};

export type V1RespondInput = {
  status: V1AssignmentStatus;
  note?: string;
};

export type V1SubstitutionInput = { candidatePersonId?: string };

export type V1AnswerSubstitutionInput = {
  status: "accepted" | "declined" | "canceled";
  note?: string;
};

/* -------------------------------------------------------------------------- */
/*                                   Plans                                    */
/* -------------------------------------------------------------------------- */

export type V1PlanItemType = "header" | "item";

export type V1PlanItem = {
  id: string;
  organizationId: string;
  eventId: string;
  sectionId: string | null;
  type: V1PlanItemType;
  title: string;
  description: string | null;
  passage: string | null;
  passageNote: string | null;
  durationSeconds: number;
  order: number;
  personId: string | null;
  customResponsible: string | null;
  songId: string | null;
};

export type V1TimedPlanItem = V1PlanItem & {
  calculatedStartTime: string;
  calculatedEndTime: string;
  timeLabel: string;
  durationLabel: string;
};

export type V1Plan = {
  eventId: string;
  startsAt: string;
  items: V1TimedPlanItem[];
};

export type V1PlanItemInput = {
  id?: string;
  type: V1PlanItemType;
  sectionId?: string | null;
  title: string;
  description?: string;
  passage?: string | null;
  passageNote?: string | null;
  durationSeconds?: number;
  order?: number;
  personId?: string | null;
  customResponsible?: string | null;
  songId?: string | null;
};

export type V1UpdatePlanItemInput = Partial<Omit<V1PlanItemInput, "id">>;

export type V1PlanTemplate = {
  id: string;
  organizationId: string;
  name: string;
  description?: string | null;
  items: V1PlanItemInput[];
};

export type V1PlanExport = {
  openMinistryPlanVersion: number;
  title: string;
  exportedAt: string;
  itemsCount: number;
  items: V1PlanItem[];
};

export type V1PlanShare = {
  token: string | null;
  enabled: boolean;
  allowPdf: boolean;
};

export type V1PlanShareInput = {
  enabled: boolean;
  allowPdf?: boolean;
  regenerate?: boolean;
};

export type V1PlanPdfJob = { jobId: string };

export type V1PublicPlanItem = {
  title: string;
  description: string | null;
  type: V1PlanItemType;
  durationSeconds: number;
  startTime: string;
  responsible: string | null;
  songTitle: string | null;
  songKey: string | null;
};

export type V1PublicPlan = {
  organizationName: string;
  event: {
    title: string;
    description: string | null;
    location: string | null;
    startsAt: string;
    endsAt: string;
    allowPdf: boolean;
  };
  items: V1PublicPlanItem[];
};

/* -------------------------------------------------------------------------- */
/*                                 Rehearsals                                 */
/* -------------------------------------------------------------------------- */

export type V1Rehearsal = V1Event;

export type V1RehearsalInput = {
  departmentId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  songIds?: string[];
};

export type V1AttendanceStatus = "present" | "absent" | "pending";

export type V1AttendanceRecord = {
  id: string;
  organizationId: string;
  eventId: string;
  personId: string;
  status: V1AttendanceStatus;
  markedByUserId: string | null;
  markedAt: string;
};

export type V1AttendanceInput = {
  personId: string;
  status: V1AttendanceStatus;
};
