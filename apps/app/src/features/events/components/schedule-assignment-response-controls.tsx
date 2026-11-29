"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, RefreshCwIcon, XIcon } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { toastActionError } from "@/components/ui/feedback-toast";
import { LoadingButton } from "@/components/ui/loading-state";
import { getApiV1ErrorMessage } from "@/lib/api-v1/client";
import {
  answerScheduleSubstitutionV1,
  requestScheduleSubstitutionV1,
  respondScheduleAssignmentV1,
  type V1AssignmentStatus,
  type V1SubstitutionStatus,
} from "@/lib/api-v1/worship-endpoints";

type ScheduleAssignmentResponseControlsProps = {
  assignmentId: string;
  initialStatus?: V1AssignmentStatus | null;
  substitution?: {
    id: string;
    status: V1SubstitutionStatus;
    canAnswer?: boolean;
  } | null;
  onUpdated?: () => void;
};

/**
 * Controles de confirmação/recusa em 1 toque e pedido/resposta de substituição
 * conectados diretamente aos endpoints v1 de `/api/v1/schedules/*`.
 */
export function ScheduleAssignmentResponseControls({
  assignmentId,
  initialStatus = null,
  substitution = null,
  onUpdated,
}: ScheduleAssignmentResponseControlsProps) {
  const router = useRouter();
  const [status, setStatus] = useState<V1AssignmentStatus | null>(initialStatus);
  const [subStatus, setSubStatus] = useState<V1SubstitutionStatus | null>(
    substitution?.status ?? null,
  );
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function handleRespond(nextStatus: V1AssignmentStatus) {
    setPendingAction(nextStatus);
    startTransition(async () => {
      try {
        await respondScheduleAssignmentV1(assignmentId, { status: nextStatus });
        setStatus(nextStatus);
        toast.success(
          nextStatus === "confirmed"
            ? "Presença confirmada na escala!"
            : "Recusa registrada na escala.",
        );
        onUpdated?.();
        router.refresh();
      } catch (error) {
        toastActionError({
          message: "Não foi possível registrar sua resposta.",
          description: getApiV1ErrorMessage(error),
          onRetry: () => handleRespond(nextStatus),
        });
      } finally {
        setPendingAction(null);
      }
    });
  }

  function handleRequestSubstitution() {
    setPendingAction("substitution");
    startTransition(async () => {
      try {
        await requestScheduleSubstitutionV1(assignmentId, {});
        setSubStatus("pending");
        toast.success("Pedido de substituição enviado à liderança.");
        onUpdated?.();
        router.refresh();
      } catch (error) {
        toastActionError({
          message: "Não foi possível solicitar substituição.",
          description: getApiV1ErrorMessage(error),
          onRetry: () => handleRequestSubstitution(),
        });
      } finally {
        setPendingAction(null);
      }
    });
  }

  function handleAnswerSubstitution(next: "accepted" | "declined" | "canceled") {
    if (!substitution?.id) return;
    setPendingAction(`sub:${next}`);
    startTransition(async () => {
      try {
        await answerScheduleSubstitutionV1(substitution.id, { status: next });
        setSubStatus(next);
        toast.success(
          next === "accepted"
            ? "Substituição aceita!"
            : next === "declined"
              ? "Substituição recusada."
              : "Pedido de substituição cancelado.",
        );
        onUpdated?.();
        router.refresh();
      } catch (error) {
        toastActionError({
          message: "Não foi possível responder à substituição.",
          description: getApiV1ErrorMessage(error),
          onRetry: () => handleAnswerSubstitution(next),
        });
      } finally {
        setPendingAction(null);
      }
    });
  }

  const isBusy = pendingAction !== null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === "confirmed" ? (
        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
          Confirmado
        </Badge>
      ) : status === "declined" ? (
        <Badge variant="outline" className="text-amber-700 dark:text-amber-300">
          Recusado
        </Badge>
      ) : null}

      <LoadingButton
        type="button"
        size="sm"
        variant={status === "confirmed" ? "secondary" : "default"}
        loading={pendingAction === "confirmed"}
        loadingLabel="Confirmando…"
        disabled={isBusy}
        onClick={() => handleRespond("confirmed")}
        className="min-h-9 gap-1.5"
      >
        <CheckIcon className="size-3.5" aria-hidden="true" />
        Confirmar
      </LoadingButton>

      <LoadingButton
        type="button"
        size="sm"
        variant="outline"
        loading={pendingAction === "declined"}
        loadingLabel="Recusando…"
        disabled={isBusy}
        onClick={() => handleRespond("declined")}
        className="min-h-9 gap-1.5"
      >
        <XIcon className="size-3.5" aria-hidden="true" />
        Recusar
      </LoadingButton>

      {subStatus === "pending" ? (
        substitution?.canAnswer ? (
          <>
            <LoadingButton
              type="button"
              size="sm"
              variant="secondary"
              loading={pendingAction === "sub:accepted"}
              loadingLabel="Aceitando…"
              disabled={isBusy}
              onClick={() => handleAnswerSubstitution("accepted")}
              className="min-h-9"
            >
              Aceitar troca
            </LoadingButton>
            <LoadingButton
              type="button"
              size="sm"
              variant="ghost"
              loading={pendingAction === "sub:declined"}
              loadingLabel="Recusando…"
              disabled={isBusy}
              onClick={() => handleAnswerSubstitution("declined")}
              className="min-h-9"
            >
              Recusar troca
            </LoadingButton>
          </>
        ) : (
          <Badge variant="secondary" className="text-xs">
            Substituição pendente
          </Badge>
        )
      ) : (
        <LoadingButton
          type="button"
          size="sm"
          variant="ghost"
          loading={pendingAction === "substitution"}
          loadingLabel="Solicitando…"
          disabled={isBusy}
          onClick={handleRequestSubstitution}
          className="min-h-9 gap-1.5 text-muted-foreground hover:text-foreground"
        >
          <RefreshCwIcon className="size-3.5" aria-hidden="true" />
          Pedir troca
        </LoadingButton>
      )}
    </div>
  );
}
