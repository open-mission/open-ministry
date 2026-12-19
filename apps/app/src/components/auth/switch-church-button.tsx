"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRightIcon } from "lucide-react";

import { toastActionError } from "@/components/ui/feedback-toast";
import { LoadingButton } from "@/components/ui/loading-state";
import { getApiV1ErrorMessage } from "@/lib/api-v1/client";
import { switchOrganizationV1 } from "@/lib/api-v1/core-endpoints";
import { clearOfflineCacheForIdentityChange } from "@/lib/offline-cache-client";

type SwitchChurchButtonProps = {
  organizationId: string;
  organizationName: string;
};

/**
 * Troca a igreja ativa usando `POST /api/v1/me/context`.
 */
export function SwitchChurchButton({
  organizationId,
  organizationName,
}: SwitchChurchButtonProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleSwitch() {
    setPending(true);
    try {
      await switchOrganizationV1(organizationId);
      clearOfflineCacheForIdentityChange();
      router.push("/");
      router.refresh();
    } catch (err) {
      toastActionError({
        message: getApiV1ErrorMessage(
          err,
          `Não foi possível acessar ${organizationName}.`,
        ),
        onRetry: handleSwitch,
      });
      setPending(false);
    }
  }

  return (
    <LoadingButton
      type="button"
      variant="outline"
      size="sm"
      loading={pending}
      loadingLabel="Abrindo…"
      onClick={handleSwitch}
      className="min-h-11 shrink-0 px-3.5 md:min-h-9"
    >
      <span>Acessar</span>
      <ArrowRightIcon className="size-3.5" aria-hidden="true" />
    </LoadingButton>
  );
}
