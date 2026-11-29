import { apiV1Request, type ApiV1RequestOptions } from "./client";

export type V1Person = {
  id: string;
  organizationId: string;
  userId: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  birthday: string | null;
  createdAt: string;
  updatedAt: string;
};

export type V1ListPeopleParams = {
  search?: string;
  departmentId?: string;
  hasAccount?: "all" | "linked" | "unlinked";
  birthdayMonth?: number;
  page?: number;
  limit?: number;
};

export type V1PersonInput = {
  name: string;
  email?: string | null;
  phone?: string | null;
  birthday?: string | null;
};

export type V1UpdatePersonInput = Partial<V1PersonInput>;

export type V1PersonDetail = {
  person: Record<string, unknown>;
  departmentIds: string[];
  assignments: Array<{
    eventId: string;
    title: string;
    startsAt: string;
    status: string;
  }>;
  canManage: boolean;
  canViewPastoral: boolean;
};

export type V1MoodEntry = {
  id: string;
  personId: string;
  date: string;
  score: number;
  needsPrayer: boolean;
  needsTalk: boolean;
  notes: string | null;
};

export type V1MoodOverview = {
  since: string;
  average: number;
  total: number;
  prayerRequests: number;
  talkRequests: number;
  recentCareRequests: Array<{
    personId: string;
    date: string;
    score: number;
    needsPrayer: boolean;
    needsTalk: boolean;
  }>;
};

export type V1MoodCheckinInput = {
  score: number;
  needsPrayer: boolean;
  needsTalk: boolean;
  notes?: string;
};

export type V1Department = {
  id: string;
  name: string;
  description: string | null;
  hasRehearsals: boolean;
  isLeader: boolean;
  isMember: boolean;
};

export type V1DepartmentInput = {
  name: string;
  description?: string | null;
};

export type V1ExperienceLevel = "beginner" | "intermediate" | "advanced";

export type V1AvailabilityPeriod = "morning" | "afternoon" | "evening";

export type V1WeeklyDay = {
  dayOfWeek: number;
  periods: V1AvailabilityPeriod[];
  notes: string | null;
  informed: boolean;
  updatedAt: string | null;
};

export type V1WeeklyAvailability = {
  personId: string;
  days: V1WeeklyDay[];
};

export type V1SaveWeeklyInput = {
  days: Array<{ dayOfWeek: number; periods: V1AvailabilityPeriod[] }>;
  generalNotes?: string;
};

export type V1SaveWeeklyResult = {
  personId: string;
  saved: number;
  updatedAt?: string | null;
};

export type V1Unavailability = {
  id: string;
  personId: string;
  date: string;
  reason: string | null;
  allDay: boolean;
  periods: V1AvailabilityPeriod[];
};

export type V1UnavailabilityInput = {
  date: string;
  reason?: string;
  allDay: boolean;
  periods: V1AvailabilityPeriod[];
};

export type V1TeamAvailabilityEntry = {
  personId: string;
  personName: string;
  date: string;
  isBlocked: boolean;
  reason: string | null;
};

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

export function listPeopleV1(
  params: V1ListPeopleParams = {},
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Person[]>(
    withQuery("/people", {
      search: params.search,
      departmentId: params.departmentId,
      hasAccount: params.hasAccount,
      birthdayMonth: params.birthdayMonth,
      page: params.page,
      limit: params.limit,
    }),
    { ...options, method: "GET" },
  );
}

export function createPersonV1(
  input: V1PersonInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Person>("/people", {
    ...options,
    method: "POST",
    body: input,
  });
}

export function getPersonV1(id: string, options?: ApiV1RequestOptions) {
  return apiV1Request<V1PersonDetail>(`/people/${segment(id)}`, {
    ...options,
    method: "GET",
  });
}

export function updatePersonV1(
  id: string,
  input: V1UpdatePersonInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Person>(`/people/${segment(id)}`, {
    ...options,
    method: "PATCH",
    body: input,
  });
}

export function deletePersonV1(
  id: string,
  input: { force?: boolean } & ApiV1RequestOptions = {},
) {
  const { force, ...options } = input;
  return apiV1Request<{ id: string }>(
    withQuery(`/people/${segment(id)}`, {
      force: force ? "true" : undefined,
    }),
    { ...options, method: "DELETE" },
  );
}

export function linkPersonV1(
  id: string,
  input: { userId: string | null; force?: boolean } & ApiV1RequestOptions,
) {
  const { userId, force, ...options } = input;
  return apiV1Request<Record<string, unknown>>(
    `/people/${segment(id)}/link`,
    {
      ...options,
      method: "POST",
      body: { userId, force: force ?? false },
    },
  );
}

export function getMoodOverviewV1(options?: ApiV1RequestOptions) {
  return apiV1Request<V1MoodOverview>("/people/mood/overview", {
    ...options,
    method: "GET",
  });
}

export function getPersonMoodHistoryV1(
  id: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1MoodEntry[]>(`/people/${segment(id)}/mood`, {
    ...options,
    method: "GET",
  });
}

export function submitMoodCheckinV1(
  input: V1MoodCheckinInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1MoodEntry>("/people/mood", {
    ...options,
    method: "POST",
    body: input,
  });
}

export function listDepartmentsV1(options?: ApiV1RequestOptions) {
  return apiV1Request<V1Department[]>("/departments", {
    ...options,
    method: "GET",
  });
}

export function createDepartmentV1(
  input: V1DepartmentInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Department>("/departments", {
    ...options,
    method: "POST",
    body: input,
  });
}

export function updateDepartmentV1(
  id: string,
  input: V1DepartmentInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Department>(`/departments/${segment(id)}`, {
    ...options,
    method: "PATCH",
    body: input,
  });
}

export function deleteDepartmentV1(
  id: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ id: string }>(`/departments/${segment(id)}`, {
    ...options,
    method: "DELETE",
  });
}

export function addDepartmentMemberV1(
  departmentId: string,
  input: { personId: string; isLeader: boolean } & ApiV1RequestOptions,
) {
  const { personId, isLeader, ...options } = input;
  return apiV1Request<Record<string, unknown>>(
    `/departments/${segment(departmentId)}/members`,
    {
      ...options,
      method: "POST",
      body: { personId, isLeader },
    },
  );
}

export function removeDepartmentMemberV1(
  departmentId: string,
  personId: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<Record<string, unknown>>(
    `/departments/${segment(departmentId)}/members/${segment(personId)}`,
    { ...options, method: "DELETE" },
  );
}

export function toggleDepartmentLeaderV1(
  departmentId: string,
  input: { personId: string; isLeader: boolean } & ApiV1RequestOptions,
) {
  const { personId, isLeader, ...options } = input;
  return apiV1Request<Record<string, unknown>>(
    `/departments/${segment(departmentId)}/leader`,
    {
      ...options,
      method: "PATCH",
      body: { personId, isLeader },
    },
  );
}

export function toggleDepartmentModuleV1(
  departmentId: string,
  moduleKey: string,
  input: { enabled: boolean } & ApiV1RequestOptions,
) {
  const { enabled, ...options } = input;
  return apiV1Request<Record<string, unknown>>(
    `/departments/${segment(departmentId)}/modules/${segment(moduleKey)}`,
    {
      ...options,
      method: "PATCH",
      body: { enabled },
    },
  );
}

export function updateMemberExperienceV1(
  departmentId: string,
  personId: string,
  input: {
    functionId: string;
    level: V1ExperienceLevel;
  } & ApiV1RequestOptions,
) {
  const { functionId, level, ...options } = input;
  return apiV1Request<Record<string, unknown>>(
    `/departments/${segment(departmentId)}/members/${segment(personId)}/experience`,
    {
      ...options,
      method: "PATCH",
      body: { functionId, level },
    },
  );
}

export function getWeeklyAvailabilityV1(options?: ApiV1RequestOptions) {
  return apiV1Request<V1WeeklyAvailability>("/availability/weekly", {
    ...options,
    method: "GET",
  });
}

export function saveWeeklyAvailabilityV1(
  input: V1SaveWeeklyInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1SaveWeeklyResult>("/availability/weekly", {
    ...options,
    method: "PUT",
    body: input,
  });
}

export function listUnavailabilitiesV1(options?: ApiV1RequestOptions) {
  return apiV1Request<V1Unavailability[]>(
    "/availability/unavailability",
    { ...options, method: "GET" },
  );
}

export function createUnavailabilityV1(
  input: V1UnavailabilityInput,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1Unavailability>("/availability/unavailability", {
    ...options,
    method: "POST",
    body: input,
  });
}

export function deleteUnavailabilityV1(
  id: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ id: string }>(
    `/availability/unavailability/${segment(id)}`,
    { ...options, method: "DELETE" },
  );
}

export function getTeamAvailabilityV1(
  params: { from: string; to: string; departmentId?: string },
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1TeamAvailabilityEntry[]>(
    withQuery("/availability/team", {
      from: params.from,
      to: params.to,
      departmentId: params.departmentId,
    }),
    { ...options, method: "GET" },
  );
}
