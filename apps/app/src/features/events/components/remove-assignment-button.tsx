"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { XIcon } from "lucide-react";
import { toast } from "sonner";

import { toastActionError } from "@/components/ui/feedback-toast";
import { getApiV1ErrorMessage } from "@/lib/api-v1/client";
import { removeScheduleAssignmentV1 } from "@/lib/api-v1/worship-endpoints";

export function RemoveAssignmentButton({
  assignmentId,
  userName,
  functionName,
  onRemove,
  onRollback,
}: {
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
      try {
        await removeScheduleAssignmentV1(assignmentId);
        toast.success("Pessoa removida da escala.");
        router.refresh();
      } catch (error) {
        onRollback?.();
        toastActionError({
          message: "Não foi possível remover da escala.",
          description: getApiV1ErrorMessage(error),
          onRetry: () => handleRemove(),
        });
      }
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
