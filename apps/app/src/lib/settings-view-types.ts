import type { ModuleKey } from "@/lib/modules/types";
import type { FullPermissionPolicy } from "@/lib/permissions/defaults";

/** Modelos de tela de Configurações, independentes da camada de dados. */

export type SessionItem = {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  isCurrent: boolean;
};

export type PasskeyViewItem = {
  id: string;
  name: string | null;
  deviceType: string | null;
  backedUp: boolean;
  createdAt: string | null;
};

export type AccountSettingsFormState =
  | {
      error?: string;
      fieldErrors?: {
        name?: string[];
        username?: string[];
        birthday?: string[];
        phone?: string[];
        image?: string[];
      };
      success?: boolean;
    }
  | undefined;

export type ChurchWhatsAppView =
  | {
      state: "blocked";
      organizationId: string;
      planName: string | null;
      reason: string;
    }
  | {
      state: "ready";
      organizationId: string;
      steps: string[];
    }
  | {
      state: "pairing" | "connected";
      organizationId: string;
      instanceName: string;
      connectionStatus: string;
      connectedPhone: string | null;
      connectedProfileName: string | null;
      lastError: string | null;
      isActive: boolean;
    };

export type OrganizationModuleSetting = {
  moduleKey: ModuleKey;
  enabled: boolean;
};

export type OrganizationPermissionSettingsData = {
  modules: OrganizationModuleSetting[];
  policy: FullPermissionPolicy;
};

export type DepartmentGrantViewItem = {
  id: string;
  departmentId: string;
  granteeUserId: string;
  granteeName: string;
  granteeEmail: string;
  moduleKey: ModuleKey;
  action: string;
  grantedByUserId: string;
  grantedByName: string;
  createdAt: Date;
};
