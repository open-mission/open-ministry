import * as React from "react";
import {
  AlertTriangleIcon,
  CompassIcon,
  ShieldAlertIcon,
} from "lucide-react";
import { cn } from "cn";

export type ErrorStateVariant = "server" | "not-found" | "forbidden";

const ERROR_PRESETS: Record<
  ErrorStateVariant,
  {
    badge: string;
    badgeClassName: string;
    iconBgClassName: string;
    title: string;
    description: string;
    Icon: typeof AlertTriangleIcon;
  }
> = {
  server: {
    badge: "ERRO AO CARREGAR · 500",
    badgeClassName: "bg-editorial-terra-bg text-editorial-terra",
    iconBgClassName:
      "bg-editorial-terra-bg text-editorial-terra border-editorial-terra/20",
    title: "Não foi possível carregar agora",
    description:
      "O servidor não respondeu a tempo. Nenhuma alteração foi perdida — tente novamente em instantes.",
    Icon: AlertTriangleIcon,
  },
  "not-found": {
    badge: "PÁGINA NÃO ENCONTRADA · 404",
    badgeClassName: "bg-editorial-paper text-muted-foreground",
    iconBgClassName: "bg-editorial-paper text-muted-foreground border-border",
    title: "Esta página não está por aqui",
    description:
      "O culto, música ou link pode ter sido removido ou alterado pela liderança da igreja.",
    Icon: CompassIcon,
  },
  forbidden: {
    badge: "ACESSO RESTRITO · 403",
    badgeClassName: "bg-editorial-amber-bg text-editorial-amber",
    iconBgClassName:
      "bg-editorial-amber-bg text-editorial-amber border-editorial-amber/25",
    title: "Área exclusiva da liderança",
    description:
      "Sua conta não possui permissão para esta área. Peça acesso ao líder do seu ministério ou administrador.",
    Icon: ShieldAlertIcon,
  },
};

export interface ErrorStateProps extends React.ComponentProps<"section"> {
  variant?: ErrorStateVariant;
  badge?: string;
  title?: string;
  description?: string;
  illustration?: React.ReactNode;
  primaryAction?: React.ReactNode;
  secondaryAction?: React.ReactNode;
}

/**
 * ST.2 — Componente reutilizável para estados de erro (`500`, `404` e `403`).
 * Toda falha comunica a situação com honestidade e oferece ação clara de saída.
 */
function ErrorState({
  variant = "server",
  badge,
  title,
  description,
  illustration,
  primaryAction,
  secondaryAction,
  className,
  ...props
}: ErrorStateProps) {
  const preset = ERROR_PRESETS[variant];
  const Icon = preset.Icon;

  return (
    <section
      role="alert"
      data-slot="error-state"
      data-variant={variant}
      className={cn(
        "mx-auto flex w-full max-w-md flex-col items-center rounded-2xl border border-border bg-card p-6 text-center shadow-xs sm:p-8",
        className,
      )}
      {...props}
    >
      {illustration ? (
        <div className="mb-5 w-full overflow-hidden rounded-xl bg-editorial-paper">
          {illustration}
        </div>
      ) : (
        <div
          className={cn(
            "mb-5 flex size-16 items-center justify-center rounded-2xl border",
            preset.iconBgClassName,
          )}
        >
          <Icon className="size-7" aria-hidden="true" />
        </div>
      )}

      <span
        className={cn(
          "inline-flex items-center rounded-full px-3 py-1 text-[11px] font-semibold tracking-wider uppercase",
          preset.badgeClassName,
        )}
      >
        {badge ?? preset.badge}
      </span>

      <h2 className="mt-3 font-heading text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
        {title ?? preset.title}
      </h2>

      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {description ?? preset.description}
      </p>

      {primaryAction || secondaryAction ? (
        <div className="mt-6 flex w-full flex-col gap-2">
          {primaryAction}
          {secondaryAction}
        </div>
      ) : null}
    </section>
  );
}

export { ErrorState };
