import * as React from "react";
import { CheckCircle2Icon, SearchXIcon } from "lucide-react";
import { cn } from "cn";

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "./empty";

export type StandardEmptyVariant = "first-time" | "filtered";

export interface StandardEmptyStateProps extends React.ComponentProps<"div"> {
  variant?: StandardEmptyVariant;
  icon?: React.ReactNode;
  title: string;
  description: string;
  primaryAction?: React.ReactNode;
  secondaryAction?: React.ReactNode;
}

/**
 * ST.4 — Componente padrão único para estados vazios (`first-time` e `filtered`)
 * construído sobre `@openministry/ui/empty`.
 */
function StandardEmptyState({
  variant = "first-time",
  icon,
  title,
  description,
  primaryAction,
  secondaryAction,
  className,
  ...props
}: StandardEmptyStateProps) {
  return (
    <Empty
      data-slot="standard-empty-state"
      data-variant={variant}
      className={cn(
        "rounded-2xl border border-border bg-card px-6 py-10",
        className,
      )}
      {...props}
    >
      <EmptyHeader>
        <EmptyMedia
          className={cn(
            "size-14 rounded-2xl",
            variant === "filtered"
              ? "bg-editorial-paper text-muted-foreground"
              : "bg-editorial-pine-soft text-editorial-pine",
          )}
        >
          {icon ?? <SearchXIcon className="size-6" aria-hidden="true" />}
        </EmptyMedia>
        <EmptyTitle className="font-heading text-lg font-semibold text-foreground">
          {title}
        </EmptyTitle>
        <EmptyDescription className="text-sm text-muted-foreground">
          {description}
        </EmptyDescription>
      </EmptyHeader>

      {primaryAction || secondaryAction ? (
        <EmptyContent className="mt-1 flex-row flex-wrap justify-center gap-2.5">
          {primaryAction}
          {secondaryAction}
        </EmptyContent>
      ) : null}
    </Empty>
  );
}

export type OnboardingChecklistStep = {
  id: string;
  label: string;
  done: boolean;
  action?: React.ReactNode;
};

export interface OnboardingChecklistCardProps
  extends React.ComponentProps<"section"> {
  badge?: string;
  title: string;
  description?: string;
  steps: readonly OnboardingChecklistStep[];
  footerAction?: React.ReactNode;
}

/**
 * ST.4 — Checklist editorial de primeiro acesso para igrejas recém-criadas.
 */
function OnboardingChecklistCard({
  badge = "PRIMEIRO ACESSO",
  title,
  description,
  steps,
  footerAction,
  className,
  ...props
}: OnboardingChecklistCardProps) {
  return (
    <section
      data-slot="onboarding-checklist-card"
      className={cn(
        "flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-xs",
        className,
      )}
      {...props}
    >
      <div className="space-y-1.5">
        <span className="inline-flex rounded-full bg-editorial-pine-soft px-3 py-1 text-[11px] font-semibold tracking-wider text-editorial-pine uppercase">
          {badge}
        </span>
        <h2 className="font-heading text-xl font-semibold tracking-tight text-foreground">
          {title}
        </h2>
        {description ? (
          <p className="text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>

      <ol className="space-y-2">
        {steps.map((step) => (
          <li
            key={step.id}
            className={cn(
              "flex min-h-11 items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm",
              step.done
                ? "border-editorial-pine/20 bg-editorial-pine-soft text-editorial-pine-dark dark:text-foreground"
                : "border-border bg-background text-foreground",
            )}
          >
            <span className="flex min-w-0 items-center gap-2 font-medium">
              {step.done ? (
                <CheckCircle2Icon
                  className="size-4 shrink-0 text-editorial-pine"
                  aria-hidden="true"
                />
              ) : null}
              <span className="truncate">{step.label}</span>
            </span>
            {step.done ? (
              <span className="shrink-0 text-xs font-semibold text-editorial-pine">
                Feito
              </span>
            ) : (
              step.action ?? null
            )}
          </li>
        ))}
      </ol>

      {footerAction ? <div className="pt-1">{footerAction}</div> : null}
    </section>
  );
}

export { OnboardingChecklistCard, StandardEmptyState };
