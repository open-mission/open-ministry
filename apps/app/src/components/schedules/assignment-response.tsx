"use client";

import { useState } from "react";
import { CheckIcon, Loader2Icon, UserRoundCheckIcon, XIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { apiV1 } from "@/lib/api-v1";
import { cn } from "@/lib/utils";

type ResponseStatus = "confirmed" | "declined";

/**
 * Confirmação/recusa em um toque (`1.2`, `2.2`) e pedido de substituição.
 * Fala com a API v1 já existente:
 * `POST /schedules/assignments/{id}/response` e `.../substitution`.
 */
export function AssignmentResponseActions({
  assignmentId,
  initialStatus,
  className,
}: {
  assignmentId: string;
  initialStatus?: ResponseStatus | null;
  className?: string;
}) {
  const [status, setStatus] = useState<ResponseStatus | null>(
    initialStatus ?? null,
  );
  const [pending, setPending] = useState<ResponseStatus | "substitution" | null>(
    null,
  );

  async function respond(next: ResponseStatus) {
    if (pending) return;
    setPending(next);
    try {
      await apiV1(`/schedules/assignments/${assignmentId}/response`, {
        method: "POST",
        json: { status: next },
      });
      setStatus(next);
      toast.success(
        next === "confirmed"
          ? "Presença confirmada."
          : "Avisamos a liderança que você não poderá servir.",
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível registrar sua resposta.",
      );
    } finally {
      setPending(null);
    }
  }

  async function requestSubstitution() {
    if (pending) return;
    setPending("substitution");
    try {
      await apiV1(`/schedules/assignments/${assignmentId}/substitution`, {
        method: "POST",
        json: {},
      });
      toast.success("Pedido de substituição enviado à liderança.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível pedir substituição.",
      );
    } finally {
      setPending(null);
    }
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      <Button
        type="button"
        size="sm"
        variant={status === "confirmed" ? "default" : "outline"}
        className="min-h-9 gap-1.5"
        aria-pressed={status === "confirmed"}
        disabled={pending !== null}
        onClick={() => respond("confirmed")}
      >
        {pending === "confirmed" ? (
          <Loader2Icon className="size-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <CheckIcon className="size-3.5" aria-hidden="true" />
        )}
        Confirmar
      </Button>

      <Button
        type="button"
        size="sm"
        variant={status === "declined" ? "destructive" : "outline"}
        className="min-h-9 gap-1.5"
        aria-pressed={status === "declined"}
        disabled={pending !== null}
        onClick={() => respond("declined")}
      >
        {pending === "declined" ? (
          <Loader2Icon className="size-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <XIcon className="size-3.5" aria-hidden="true" />
        )}
        Não posso
      </Button>

      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="min-h-9 gap-1.5 text-santuario-tinta-suave"
        disabled={pending !== null}
        onClick={requestSubstitution}
      >
        {pending === "substitution" ? (
          <Loader2Icon className="size-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <UserRoundCheckIcon className="size-3.5" aria-hidden="true" />
        )}
        Pedir substituto
      </Button>
    </div>
  );
}