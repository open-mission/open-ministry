"use client";

import * as React from "react";
import { ClockIcon, RefreshCwIcon } from "lucide-react";
import { cn } from "cn";

import { Button } from "./button";
import { Skeleton } from "./skeleton";
import { Spinner } from "./spinner";

export type PageSkeletonVariant =
  | "desktop-overview"
  | "mobile-home"
  | "list"
  | "detail";

export interface PageSkeletonProps extends React.ComponentProps<"div"> {
  variant?: PageSkeletonVariant;
  label?: string;
}

/**
 * ST.1 — Esqueletos proporcionais com a mesma geometria do conteúdo final
 * para evitar salto de layout (*zero layout shift*) durante o carregamento inicial.
 */
function PageSkeleton({
  variant = "desktop-overview",
  label = "Carregando conteúdo",
  className,
  ...props
}: PageSkeletonProps) {
  if (variant === "mobile-home") {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={label}
        className={cn("mx-auto w-full max-w-md space-y-4", className)}
        {...props}
      >
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-28 rounded-md bg-editorial-skeleton" />
          <Skeleton className="h-7 w-48 rounded-lg bg-editorial-skeleton" />
        </div>
        <div className="space-y-3 rounded-2xl border border-border/60 bg-editorial-paper/60 p-4">
          <Skeleton className="h-4 w-24 rounded-full bg-editorial-skeleton" />
          <Skeleton className="h-6 w-3/4 rounded-md bg-editorial-skeleton" />
          <Skeleton className="h-3.5 w-44 rounded-md bg-editorial-skeleton" />
          <div className="flex gap-2 pt-1">
            <Skeleton className="h-11 flex-1 rounded-xl bg-editorial-skeleton" />
            <Skeleton className="h-11 w-24 rounded-xl bg-editorial-skeleton" />
          </div>
        </div>
        <div className="space-y-2.5">
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="flex items-center gap-3 rounded-xl border border-border/60 bg-card p-3"
            >
              <Skeleton className="size-9 shrink-0 rounded-lg bg-editorial-skeleton" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-3/4 rounded bg-editorial-skeleton" />
                <Skeleton className="h-3 w-1/2 rounded bg-editorial-skeleton" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === "list") {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={label}
        className={cn("mx-auto w-full max-w-6xl space-y-4", className)}
        {...props}
      >
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-8 w-52 rounded-lg bg-editorial-skeleton" />
          <Skeleton className="h-9 w-32 rounded-lg bg-editorial-skeleton" />
        </div>
        <div className="space-y-2.5">
          {[0, 1, 2, 3, 4].map((index) => (
            <div
              key={index}
              className="flex items-center justify-between gap-4 rounded-xl border border-border/60 bg-card px-4 py-3.5"
            >
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-56 rounded bg-editorial-skeleton" />
                <Skeleton className="h-3 w-36 rounded bg-editorial-skeleton" />
              </div>
              <Skeleton className="h-7 w-20 rounded-md bg-editorial-skeleton" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === "detail") {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={label}
        className={cn("mx-auto w-full max-w-5xl space-y-5", className)}
        {...props}
      >
        <Skeleton className="h-4 w-32 rounded bg-editorial-skeleton" />
        <Skeleton className="h-36 w-full rounded-2xl bg-editorial-skeleton" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Skeleton className="h-64 w-full rounded-2xl bg-editorial-skeleton lg:col-span-8" />
          <Skeleton className="h-64 w-full rounded-2xl bg-editorial-skeleton lg:col-span-4" />
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className={cn("mx-auto w-full max-w-6xl space-y-6", className)}
      {...props}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-36 rounded bg-editorial-skeleton" />
          <Skeleton className="h-8 w-56 rounded-lg bg-editorial-skeleton" />
        </div>
        <Skeleton className="h-9 w-32 rounded-lg bg-editorial-skeleton" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <Skeleton className="h-44 w-full rounded-2xl bg-editorial-skeleton" />
          <div className="space-y-2.5">
            {[0, 1, 2].map((index) => (
              <div
                key={index}
                className="flex items-center justify-between gap-4 rounded-xl border border-border/60 bg-card p-3.5"
              >
                <div className="space-y-2">
                  <Skeleton className="h-4 w-52 rounded bg-editorial-skeleton" />
                  <Skeleton className="h-3 w-32 rounded bg-editorial-skeleton" />
                </div>
                <Skeleton className="h-7 w-20 rounded-lg bg-editorial-skeleton" />
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-4 lg:col-span-4">
          <Skeleton className="h-40 w-full rounded-2xl bg-editorial-skeleton" />
          <Skeleton className="h-56 w-full rounded-2xl bg-editorial-skeleton" />
        </div>
      </div>
    </div>
  );
}

/**
 * ST.1 — Indicador de atualização suave sem apagar a lista já visível.
 */
function RefreshIndicator({
  label = "Atualizando…",
  className,
  ...props
}: React.ComponentProps<"div"> & { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center gap-2 rounded-full bg-editorial-pine-soft px-3 py-1.5 text-xs font-semibold text-editorial-pine",
        className,
      )}
      {...props}
    >
      <RefreshCwIcon className="size-3.5 animate-spin motion-reduce:animate-none" />
      <span>{label}</span>
    </div>
  );
}

/**
 * ST.1 — Aviso discreto para operações acima de ~2 segundos.
 */
function SlowOperationNotice({
  label = "Ainda trabalhando… quase pronto",
  className,
  ...props
}: React.ComponentProps<"div"> & { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center gap-2 rounded-full bg-editorial-amber-bg px-3 py-1.5 text-xs font-semibold text-editorial-amber",
        className,
      )}
      {...props}
    >
      <ClockIcon className="size-3.5 shrink-0" />
      <span>{label}</span>
    </div>
  );
}

export interface LoadingButtonProps
  extends React.ComponentProps<typeof Button> {
  loading?: boolean;
  loadingLabel?: string;
}

/**
 * ST.1 / ST.6 — Botão com estado de carregamento que mantém a largura estável
 * (o rótulo original fica invisível no grid para evitar deslocamento horizontal).
 */
function LoadingButton({
  loading = false,
  loadingLabel = "Salvando…",
  disabled,
  className,
  children,
  ...props
}: LoadingButtonProps) {
  return (
    <Button
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-loading={loading ? "true" : undefined}
      className={cn("relative grid place-items-center", className)}
      {...props}
    >
      <span
        className={cn(
          "col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5",
          loading && "invisible",
        )}
      >
        {children}
      </span>
      {loading ? (
        <span className="col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5">
          <Spinner className="size-3.5" />
          <span>{loadingLabel}</span>
        </span>
      ) : null}
    </Button>
  );
}

export {
  LoadingButton,
  PageSkeleton,
  RefreshIndicator,
  SlowOperationNotice,
};
