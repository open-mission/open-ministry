"use client";

import { AlertCircleIcon, Loader2Icon, RefreshCwIcon, WifiOffIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

type CalendarWindowStatusProps = {
  isLoading: boolean;
  isRefreshing: boolean;
  isSlow: boolean;
  isOffline: boolean;
  errorMessage: string | null;
  onRetry: () => void;
};

export function CalendarWindowStatus({
  isLoading,
  isRefreshing,
  isSlow,
  isOffline,
  errorMessage,
  onRetry,
}: CalendarWindowStatusProps) {
  if (errorMessage) {
    return (
      <div
        role="alert"
        className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-santuario-terra/30 bg-santuario-terra-fundo px-3 py-2 text-xs text-santuario-tinta md:mb-0"
      >
        <div className="flex min-w-0 items-center gap-2">
          <AlertCircleIcon
            className="size-4 shrink-0 text-santuario-terra"
            aria-hidden="true"
          />
          <span className="font-medium">{errorMessage}</span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRetry}
          className="min-h-11 gap-1.5 rounded-lg border-santuario-terra/30 bg-santuario-cartao text-xs font-semibold text-santuario-tinta hover:bg-santuario-alabastro md:min-h-8"
        >
          <RefreshCwIcon className="size-3.5" aria-hidden="true" />
          Tentar novamente
        </Button>
      </div>
    );
  }

  if (isOffline) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-santuario-ambar/30 bg-santuario-ambar-fundo px-3 py-2 text-xs text-santuario-tinta md:mb-0"
      >
        <div className="flex min-w-0 items-center gap-2">
          <WifiOffIcon
            className="size-4 shrink-0 text-santuario-ambar"
            aria-hidden="true"
          />
          <span className="font-medium">
            Sem conexão. Exibindo os compromissos já carregados neste período.
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRetry}
          className="min-h-11 gap-1.5 rounded-lg border-santuario-ambar/30 bg-santuario-cartao text-xs font-semibold text-santuario-tinta hover:bg-santuario-alabastro md:min-h-8"
        >
          <RefreshCwIcon className="size-3.5" aria-hidden="true" />
          Tentar novamente
        </Button>
      </div>
    );
  }

  if (!isLoading && !isRefreshing) {
    return null;
  }

  const statusLabel = isSlow
    ? "Ainda carregando este período…"
    : isLoading
      ? "Carregando compromissos deste período…"
      : "Atualizando período…";

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-2 flex shrink-0 items-center gap-2 rounded-lg bg-santuario-alabastro px-3 py-1.5 text-xs text-santuario-tinta-suave md:mb-0"
    >
      <Loader2Icon
        className="size-3.5 shrink-0 motion-safe:animate-spin"
        aria-hidden="true"
      />
      <span>{statusLabel}</span>
    </div>
  );
}
