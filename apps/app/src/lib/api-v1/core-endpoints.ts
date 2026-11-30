import {
  apiV1Request,
  type ApiV1RequestOptions,
} from "./client";

export type V1UserPreferences = {
  theme: "system" | "light" | "dark";
  locale: "pt-BR" | "en";
  emailNotifications: boolean;
  whatsappNotifications: boolean;
};

export type V1SettingsPayload = {
  church: {
    id: string;
    name: string;
    slug: string;
    logo?: string | null;
  } | null;
  profile: {
    userId: string;
    email: string;
    name?: string | null;
  };
  preferences: V1UserPreferences;
  modules: Array<{
    key: string;
    enabled: boolean;
  }>;
};

export type V1MePayload = {
  userId: string;
  email: string;
  organizationId: string | null;
  role: string | null;
  scopes: string[];
};

export function getMeV1(options?: ApiV1RequestOptions) {
  return apiV1Request<V1MePayload>("/me", { ...options, method: "GET" });
}

export function switchOrganizationV1(
  organizationId: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ organizationId: string }>("/me/context", {
    ...options,
    method: "POST",
    body: { organizationId },
  });
}

/**
 * Aceita um convite usando exclusivamente a sessão autenticada verificada
 * (nunca envia `email` no corpo, conforme contrato v1 auditado).
 */
export function acceptInvitationV1(
  invitationId: string,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ invitationId: string; organizationId: string }>(
    `/invitations/${encodeURIComponent(invitationId)}/accept`,
    {
      ...options,
      method: "POST",
    },
  );
}

export function submitOnboardingProfileV1(
  input: { phone: string; birthday: string },
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ updated: boolean }>("/onboarding/profile", {
    ...options,
    method: "POST",
    body: input,
  });
}

export function completeOnboardingTourV1(options?: ApiV1RequestOptions) {
  return apiV1Request<{ completed: boolean }>("/onboarding/tour", {
    ...options,
    method: "POST",
  });
}

export function getSettingsV1(options?: ApiV1RequestOptions) {
  return apiV1Request<V1SettingsPayload>("/settings", {
    ...options,
    method: "GET",
  });
}

export function updateChurchSettingsV1(
  input: { name: string; slug?: string },
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ id: string; name: string; slug: string }>(
    "/settings/church",
    {
      ...options,
      method: "PATCH",
      body: input,
    },
  );
}

export function updateUserPreferencesV1(
  input: V1UserPreferences,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<V1UserPreferences>("/settings/preferences", {
    ...options,
    method: "PATCH",
    body: input,
  });
}

export function toggleModuleV1(
  moduleKey: string,
  enabled: boolean,
  options?: ApiV1RequestOptions,
) {
  return apiV1Request<{ moduleKey: string; enabled: boolean }>(
    `/settings/modules/${encodeURIComponent(moduleKey)}`,
    {
      ...options,
      method: "PATCH",
      body: { enabled },
    },
  );
}

export function getOfflineDataV1<T = unknown>(options?: ApiV1RequestOptions) {
  return apiV1Request<T>("/offline-data", {
    ...options,
    method: "GET",
  });
}
