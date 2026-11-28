"use client";

import { toast } from "sonner";

import { useDeleteSongMutation } from "@/hooks/use-songs";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toastActionError } from "@/components/ui/feedback-toast";
import { LoadingButton } from "@/components/ui/loading-state";
import { getApiV1ErrorMessage } from "@/lib/api-v1/client";

type DeleteSongDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  songId: string;
  songTitle: string;
  onSongDeleted?: (songId: string) => void;
};

export function DeleteSongDialog({
  open,
  onOpenChange,
  songId,
  songTitle,
  onSongDeleted,
}: DeleteSongDialogProps) {
  const deleteMutation = useDeleteSongMutation();
  const isPending = deleteMutation.isPending;

  const handleDelete = async () => {
    try {
      await deleteMutation.mutateAsync(songId);
      toast.success("Música removida do repertório.");
      onSongDeleted?.(songId);
      onOpenChange(false);
    } catch (err: unknown) {
      toastActionError({
        message: "Erro ao excluir música.",
        description: getApiV1ErrorMessage(err),
        onRetry: () => {
          void handleDelete();
        },
      });
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir &quot;{songTitle}&quot;?</AlertDialogTitle>
          <AlertDialogDescription>
            Esta ação removerá a música do repertório da igreja. Músicas já
            vinculadas a cronogramas passados permanecerão registradas no
            histórico.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancelar</AlertDialogCancel>
          <LoadingButton
            type="button"
            variant="destructive"
            loading={isPending}
            loadingLabel="Excluindo…"
            onClick={handleDelete}
            className="gap-1.5"
          >
            Excluir música
          </LoadingButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
