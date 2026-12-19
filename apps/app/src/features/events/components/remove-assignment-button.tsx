"use client";

import { invalidateEventPreview } from "@/features/events/components/invalidate-event-preview";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { XIcon } from "lucide-react";
import { toast } from "sonner";

import { removeScheduleAssignmentAction } from "@/app/actions/events";
import { toastActionError } from "@/components/ui/feedback-toast";

export function RemoveAssignmentButton({
  eventId,
  assignmentId,
  userName,
  functionName,
  onRemove,
  onRollback,
}: {
  eventId: string;
  assignmentId: string;
  userName: string;
  functionName: string;
  onRemove?: () => void;
  onRollback?: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function handleRemove() {
    onRemove?.();
    startTransition(async () => {
      // Mesma server action que adiciona: apaga, invalida o cache da tela e
      // avisa a pessoa. Pela API v1 a remoção não invalidava nada, então o
      // `router.refresh()` reidratava a lista antiga por até dois minutos.
      const result = await removeScheduleAssignmentAction(assignmentId);

      if (result.ok) {
        invalidateEventPreview(eventId);
        toast.success("Pessoa removida da escala.");
        router.refresh();
        return;
      }

      onRollback?.();
      toastActionError({
        message: "Não foi possível remover da escala.",
        description: result.error,
        onRetry: () => handleRemove(),
      });
    });
  }

  return (
    <button
      type="button"
      className="relative ml-0.5 flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors after:absolute after:-inset-2 after:rounded-full after:content-[''] hover:bg-destructive/15 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
      aria-label={`Remover ${userName} de ${functionName}`}
      title={`Remover ${userName} de ${functionName}`}
      disabled={pending}
      onClick={handleRemove}
    >
      <XIcon className="size-3.5" />
    </button>
  );
}
