import * as React from "react";
import {
  AlertCircleIcon,
  Link2OffIcon,
  MailXIcon,
  UsersIcon,
  WifiOffIcon,
} from "lucide-react";
import { cn } from "cn";

export interface OfflineStatusBannerProps extends React.ComponentProps<"div"> {
  tone?: "light" | "stage";
  lastSyncedAt?: string;
  queuedCount?: number;
  action?: React.ReactNode;
}

/**
 * ST.3 — Faixa de modo offline (claro no app e escuro no Modo Palco).
 */
function OfflineStatusBanner({
  tone = "light",
  lastSyncedAt,
  queuedCount = 0,
  action,
  className,
  ...props
}: OfflineStatusBannerProps) {
  const isStage = tone === "stage";

  return (
    <div
      role="status"
      aria-live="polite"
      data-slot="offline-status-banner"
      data-tone={tone}
      className={cn(
        "flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs",
        isStage
          ? "border-[#7C561F] bg-[#3D2B12] text-[#FCE7B2]"
          : "border-editorial-amber/30 bg-editorial-amber-bg text-editorial-amber",
        className,
      )}
      {...props}
    >
      <div className="flex min-w-0 items-center gap-2">
        <WifiOffIcon className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate font-semibold">
          Sem internet
          {lastSyncedAt ? ` · Exibindo cópia salva às ${lastSyncedAt}` : ""}
          {queuedCount > 0
            ? ` · ${queuedCount} ${queuedCount === 1 ? "alteração" : "alterações"} na fila`
            : ""}
        </span>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export type ExpiredLinkVariant = "invitation" | "share";

export interface ExpiredLinkStateProps extends React.ComponentProps<"section"> {
  variant?: ExpiredLinkVariant;
  brand?: React.ReactNode;
  title?: string;
  description?: string;
  primaryAction?: React.ReactNode;
  secondaryAction?: React.ReactNode;
}

/**
 * ST.3 — Layout reutilizável para convites expirados (`/accept-invitation/[id]`)
 * e links públicos revogados (`/share/cronograma/[token]`).
 */
function ExpiredLinkState({
  variant = "invitation",
  brand,
  title,
  description,
  primaryAction,
  secondaryAction,
  className,
  ...props
}: ExpiredLinkStateProps) {
  const isInvitation = variant === "invitation";
  const Icon = isInvitation ? MailXIcon : Link2OffIcon;

  return (
    <section
      role="status"
      data-slot="expired-link-state"
      data-variant={variant}
      className={cn(
        "mx-auto flex w-full max-w-md flex-col rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-8",
        className,
      )}
      {...props}
    >
      {brand ? <div className="mb-5 flex items-center gap-2.5">{brand}</div> : null}

      <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl bg-editorial-paper px-4 py-8 text-center">
        <div
          className={cn(
            "flex size-14 items-center justify-center rounded-full",
            isInvitation
              ? "bg-editorial-amber-bg text-editorial-amber"
              : "border border-border bg-card text-muted-foreground",
          )}
        >
          <Icon className="size-6" aria-hidden="true" />
        </div>
        <span
          className={cn(
            "inline-flex rounded-full px-3 py-1 text-[11px] font-semibold tracking-wider uppercase",
            isInvitation
              ? "bg-editorial-amber-bg text-editorial-amber"
              : "border border-border bg-card text-muted-foreground",
          )}
        >
          {isInvitation ? "Convite expirado" : "Link indisponível"}
        </span>
      </div>

      <h1 className="mt-5 font-heading text-xl font-semibold tracking-tight text-foreground">
        {title ??
          (isInvitation
            ? "Este link de convite venceu"
            : "Cronograma indisponível")}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {description ??
          (isInvitation
            ? "Por segurança, links de convite expiram após alguns dias. Peça um novo convite à liderança da sua igreja."
            : "O link público deste culto foi desativado pela secretaria ou o culto já foi encerrado.")}
      </p>

      {primaryAction || secondaryAction ? (
        <div className="mt-6 flex flex-col gap-2">
          {primaryAction}
          {secondaryAction}
        </div>
      ) : null}
    </section>
  );
}

export type CollaborativeConflictVariant =
  | "changed"
  | "already-done"
  | "partial-failure";

export interface CollaborativeConflictBannerProps
  extends React.ComponentProps<"div"> {
  variant?: CollaborativeConflictVariant;
  title: string;
  description: string;
  actions?: React.ReactNode;
}

/**
 * ST.5 — Aviso de conflito colaborativo ou falha parcial em lote.
 * Evita sobrescrever silenciosamente a edição de outro líder.
 */
function CollaborativeConflictBanner({
  variant = "changed",
  title,
  description,
  actions,
  className,
  ...props
}: CollaborativeConflictBannerProps) {
  const styles =
    variant === "partial-failure"
      ? "border-editorial-terra/30 bg-editorial-terra-bg text-editorial-terra"
      : variant === "already-done"
        ? "border-editorial-pine/25 bg-editorial-pine-soft text-editorial-pine-dark dark:text-foreground"
        : "border-editorial-amber/35 bg-editorial-amber-bg/70 text-editorial-amber";

  const Icon =
    variant === "partial-failure"
      ? AlertCircleIcon
      : variant === "already-done"
        ? UsersIcon
        : AlertCircleIcon;

  return (
    <div
      role="alert"
      data-slot="collaborative-conflict-banner"
      data-variant={variant}
      className={cn(
        "flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between",
        styles,
        className,
      )}
      {...props}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  );
}

export {
  CollaborativeConflictBanner,
  ExpiredLinkState,
  OfflineStatusBanner,
};
