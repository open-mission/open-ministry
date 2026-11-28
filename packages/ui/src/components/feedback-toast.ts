"use client";

import { toast } from "sonner";

export const UNDO_TOAST_DURATION_MS = 8000;

export interface UndoToastOptions {
  message: string;
  description?: string;
  undoLabel?: string;
  durationMs?: number;
  onUndo: () => void | Promise<void>;
}

/**
 * ST.6 — Toast padronizado com janela de desfazer (`Desfazer · 8s`).
 */
export function toastUndo({
  message,
  description,
  undoLabel = "Desfazer",
  durationMs = UNDO_TOAST_DURATION_MS,
  onUndo,
}: UndoToastOptions) {
  return toast(message, {
    description,
    duration: durationMs,
    action: {
      label: undoLabel,
      onClick: () => {
        void onUndo();
      },
    },
  });
}

export interface BackgroundProgressToastOptions {
  id?: string | number;
  message: string;
  stepLabel?: string;
}

/**
 * ST.6 — Toast para tarefas assíncronas em 2º plano (ex.: geração de PDF).
 */
export function toastBackgroundProgress({
  id,
  message,
  stepLabel,
}: BackgroundProgressToastOptions) {
  return toast.loading(message, {
    id,
    description: stepLabel,
  });
}

export interface ActionErrorToastOptions {
  message: string;
  description?: string;
  retryLabel?: string;
  onRetry?: () => void | Promise<void>;
}

/**
 * ST.6 — Toast de falha honesta com opção direta de tentar novamente.
 */
export function toastActionError({
  message,
  description,
  retryLabel = "Tentar novamente",
  onRetry,
}: ActionErrorToastOptions) {
  return toast.error(message, {
    description,
    action: onRetry
      ? {
          label: retryLabel,
          onClick: () => {
            void onRetry();
          },
        }
      : undefined,
  });
}
