import { apiV1Request, type ApiV1RequestOptions } from "./client";
import type {
  V1AnswerSubstitutionInput,
  V1AssignInput,
  V1Assignment,
  V1AssignmentResponse,
  V1AttendanceInput,
  V1AttendanceRecord,
  V1DeleteEventResult,
  V1Event,
  V1EventInput,
  V1EventScope,
  V1ListEventsParams,
  V1MonthlyGridEntry,
  V1Plan,
  V1PlanExport,
  V1PlanItem,
  V1PlanItemInput,
  V1PlanPdfJob,
  V1PlanShare,
  V1PlanShareInput,
  V1PlanTemplate,
  V1PublicPlan,
  V1Rehearsal,
  V1RehearsalInput,
  V1RespondInput,
  V1Schedule,
  V1SubstitutionInput,
  V1SubstitutionRequest,
  V1UpdateEventInput,
  V1UpdatePlanItemInput,
} from "./worship-types";

export type * from "./worship-types";

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

function withQuery(path: string, params: Record<string, unknown>) {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    query.set(key, String(value));
  }

  const suffix = query.toString();
  return suffix ? `${path}?${suffix}` : path;
}

const segment = (value: string) => encodeURIComponent(value);

/* -------------------------------------------------------------------------- */
/*                                   Events                                   */
/* -------------------------------------------------------------------------- */

export function listEventsV1(
  params: V1ListEventsParams = {},
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Event[]>(
    withQuery("/events", {
      from: params.from,
      to: params.to,
      kind: params.kind,
      departmentId: params.departmentId,
      page: params.page,
      limit: params.limit,
    }),
    { ...options, method: "GET" },
  );
}

export function listCalendarEventsV1(
  params: V1ListEventsParams = {},
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Event[]>(
    withQuery("/calendar/events", {
      from: params.from,
      to: params.to,
      kind: params.kind,
      departmentId: params.departmentId,
      page: params.page,
      limit: params.limit,
    }),
    { ...options, method: "GET" },
  );
}

export function createEventV1(
  input: V1EventInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Event>("/events", {
    ...options,
    method: "POST",
    body: input,
  });
}

export function getEventV1(id: string, options?: ApiV1RequestOptions) {
  return apiV1Request<V1Event>(`/events/${segment(id)}`, {
    ...options,
    method: "GET",
  });
}

export function updateEventV1(
  id: string,
  input: V1UpdateEventInput,
  options?: ApiV1RequestOptions & { scope?: V1EventScope },
) {
  const { scope, ...rest } = options ?? {};
  return apiV1Request<V1Event>(
    withQuery(`/events/${segment(id)}`, { scope }),
    { ...rest, method: "PATCH", body: input },
  );
}

export function deleteEventV1(
  id: string,
  scope: V1EventScope = "single",
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1DeleteEventResult>(
    withQuery(`/events/${segment(id)}`, { scope }),
    { ...options, method: "DELETE" },
  );
}

/* -------------------------------------------------------------------------- */
/*                                 Schedules                                  */
/* -------------------------------------------------------------------------- */

export function listScheduleV1(
  eventId: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Schedule>(
    withQuery("/schedules", { eventId }),
    { ...options, method: "GET" },
  );
}

export function getScheduleMonthV1(
  params: { from: string; to: string },
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1MonthlyGridEntry[]>(
    withQuery("/schedules/month", { from: params.from, to: params.to }),
    { ...options, method: "GET" },
  );
}

export function assignSchedulePersonV1(
  input: V1AssignInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Assignment>("/schedules/assignments", {
    ...options,
    method: "POST",
    body: input,
  });
}

export function removeScheduleAssignmentV1(
  assignmentId: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ id: string }>(
    `/schedules/assignments/${segment(assignmentId)}`,
    { ...options, method: "DELETE" },
  );
}

export function respondScheduleAssignmentV1(
  assignmentId: string,
  input: V1RespondInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1AssignmentResponse>(
    `/schedules/assignments/${segment(assignmentId)}/response`,
    { ...options, method: "POST", body: input },
  );
}

export function requestScheduleSubstitutionV1(
  assignmentId: string,
  input: V1SubstitutionInput = {},
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1SubstitutionRequest>(
    `/schedules/assignments/${segment(assignmentId)}/substitution`,
    { ...options, method: "POST", body: input },
  );
}

export function answerScheduleSubstitutionV1(
  requestId: string,
  input: V1AnswerSubstitutionInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1SubstitutionRequest>(
    `/schedules/substitutions/${segment(requestId)}`,
    { ...options, method: "PATCH", body: input },
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Plans                                    */
/* -------------------------------------------------------------------------- */

export function getPlanV1(eventId: string, options?: ApiV1RequestOptions) {
  return apiV1Request<V1Plan>(`/plans/${segment(eventId)}`, {
    ...options,
    method: "GET",
  });
}

export function createPlanItemV1(
  eventId: string,
  input: V1PlanItemInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1PlanItem>(
    `/plans/${segment(eventId)}/items`,
    { ...options, method: "POST", body: input },
  );
}

export function updatePlanItemV1(
  itemId: string,
  input: V1UpdatePlanItemInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1PlanItem>(`/plans/items/${segment(itemId)}`, {
    ...options,
    method: "PATCH",
    body: input,
  });
}

export function deletePlanItemV1(
  itemId: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ id: string }>(`/plans/items/${segment(itemId)}`, {
    ...options,
    method: "DELETE",
  });
}

export function reorderPlanItemsV1(
  eventId: string,
  orderedIds: string[],
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ eventId: string; orderedIds: string[] }>(
    `/plans/${segment(eventId)}/order`,
    { ...options, method: "PUT", body: { orderedIds } },
  );
}

export function listPlanTemplatesV1(options?: ApiV1RequestOptions) {
  return apiV1Request<V1PlanTemplate[]>("/plans/templates", {
    ...options,
    method: "GET",
  });
}

export function savePlanTemplateV1(
  eventId: string,
  name: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1PlanTemplate>(
    `/plans/${segment(eventId)}/template`,
    { ...options, method: "POST", body: { name } },
  );
}

export function applyPlanTemplateV1(
  eventId: string,
  templateId: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ eventId: string; templateId: string }>(
    `/plans/${segment(eventId)}/template/${segment(templateId)}/apply`,
    { ...options, method: "POST" },
  );
}

export function deletePlanTemplateV1(
  templateId: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ id: string }>(
    `/plans/templates/${segment(templateId)}`,
    { ...options, method: "DELETE" },
  );
}

export function exportPlanV1(eventId: string, options?: ApiV1RequestOptions) {
  return apiV1Request<V1PlanExport>(`/plans/${segment(eventId)}/export`, {
    ...options,
    method: "GET",
  });
}

export function importPlanV1(
  eventId: string,
  input: { title?: string; items: V1PlanItemInput[] },
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ eventId: string; imported: number }>(
    `/plans/${segment(eventId)}/import`,
    { ...options, method: "POST", body: input },
  );
}

export function togglePlanShareV1(
  eventId: string,
  input: V1PlanShareInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1PlanShare>(
    `/plans/${segment(eventId)}/share`,
    { ...options, method: "POST", body: input },
  );
}

export function requestPlanPdfV1(
  eventId: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1PlanPdfJob>(`/plans/${segment(eventId)}/pdf`, {
    ...options,
    method: "POST",
  });
}

export function getPublicPlanV1(
  token: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1PublicPlan>(`/share/plans/${segment(token)}`, {
    ...options,
    method: "GET",
  });
}

/* -------------------------------------------------------------------------- */
/*                                 Rehearsals                                 */
/* -------------------------------------------------------------------------- */

export function listRehearsalsV1(
  departmentId: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Rehearsal[]>(
    withQuery("/rehearsals", { departmentId }),
    { ...options, method: "GET" },
  );
}

export function createRehearsalV1(
  input: V1RehearsalInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Rehearsal>("/rehearsals", {
    ...options,
    method: "POST",
    body: input,
  });
}

export function deleteRehearsalV1(
  id: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ id: string }>(`/rehearsals/${segment(id)}`, {
    ...options,
    method: "DELETE",
  });
}

export function listRehearsalAttendanceV1(
  id: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1AttendanceRecord[]>(
    `/rehearsals/${segment(id)}/attendance`,
    { ...options, method: "GET" },
  );
}

export function markRehearsalAttendanceV1(
  id: string,
  input: V1AttendanceInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1AttendanceRecord>(
    `/rehearsals/${segment(id)}/attendance`,
    { ...options, method: "POST", body: input },
  );
}
