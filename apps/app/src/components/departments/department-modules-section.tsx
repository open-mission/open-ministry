"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BlocksIcon, CheckCircle2Icon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toastActionError } from "@/components/ui/feedback-toast";
import { Switch } from "@/components/ui/switch";
import { getApiV1ErrorMessage } from "@/lib/api-v1/client";
import { toggleDepartmentModuleV1 } from "@/lib/api-v1/ministerial-endpoints";
import { AVAILABLE_MODULES, type ModuleKey } from "@/lib/modules";
import { cn } from "@/lib/utils";

type DepartmentModulesSectionProps = {
  departmentId: string;
  activeModuleKeys: string[];
  churchModuleAvailability?: Record<string, boolean>;
  canManage: boolean;
};

export function DepartmentModulesSection({
  departmentId,
  activeModuleKeys,
  churchModuleAvailability,
  canManage,
}: DepartmentModulesSectionProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [optimisticKeys, setOptimisticKeys] = useOptimistic(
    activeModuleKeys,
    (current, update: { key: string; enabled: boolean }) => {
      if (update.enabled) {
        return current.includes(update.key)
          ? current
          : [...current, update.key];
      }
      return current.filter((k) => k !== update.key);
    },
  );

  const handleToggle = (moduleKey: ModuleKey, nextChecked: boolean) => {
    startTransition(async () => {
      setOptimisticKeys({ key: moduleKey, enabled: nextChecked });

      try {
        await toggleDepartmentModuleV1(departmentId, moduleKey, {
          enabled: nextChecked,
        });
        router.refresh();
        toast.success(
          nextChecked
            ? "Módulo ativado para este departamento!"
            : "Módulo desativado para este departamento.",
        );
      } catch (error) {
        toastActionError({
          message: "Não foi possível alterar o módulo.",
          description: getApiV1ErrorMessage(error),
          onRetry: () => handleToggle(moduleKey, nextChecked),
        });
      }
    });
  };

  return (
    <Card className="min-w-0 overflow-hidden border-border/80 shadow-xs">
      <CardHeader className="gap-1.5 pb-4">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <BlocksIcon className="size-4" />
          </span>
          <CardTitle className="font-heading text-xl tracking-tight">
            Módulos do Departamento
          </CardTitle>
        </div>
        <CardDescription className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          Ative módulos específicos para conceder aos membros deste
          departamento acesso a ferramentas dedicadas (como repertório de
          músicas, escalas avançadas e itens no menu lateral).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 pt-0">
        <div className="divide-y divide-border/60 rounded-xl border border-border/70 bg-card/60">
          {AVAILABLE_MODULES.map((mod) => {
            const isGloballyDisabled =
              churchModuleAvailability &&
              churchModuleAvailability[mod.key] === false;
            const isChecked = optimisticKeys.includes(mod.key);
            const isRehearsalModule = mod.key === "rehearsals";
            const Icon = mod.icon;

            return (
              <div
                key={mod.key}
                className={cn(
                  "flex flex-col gap-3 p-4 transition-colors sm:flex-row sm:items-center sm:justify-between",
                  isRehearsalModule &&
                    "bg-editorial-pine-soft/40 ring-1 ring-editorial-pine/15 ring-inset",
                )}
              >
                <div className="flex items-start gap-3.5">
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-xl",
                      isRehearsalModule
                        ? "bg-editorial-pine-soft text-editorial-pine"
                        : "bg-accent/30 text-accent-foreground",
                    )}
                  >
                    <Icon className="size-5" />
                  </span>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {mod.name}
                      </span>
                      {mod.badge ? (
                        <Badge
                          variant="secondary"
                          className="h-5 px-1.5 text-[10px] font-normal"
                        >
                          {mod.badge}
                        </Badge>
                      ) : null}
                      {isGloballyDisabled ? (
                        <Badge variant="outline" className="text-[10px] text-amber-600 dark:text-amber-400 border-amber-300">
                          Desativado na igreja
                        </Badge>
                      ) : isChecked ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2Icon className="size-3" />
                          Ativo no departamento
                        </span>
                      ) : null}
                    </div>
                    {isRehearsalModule ? (
                      <p className="text-sm font-semibold text-foreground">
                        Este departamento realiza ensaios?
                      </p>
                    ) : null}
                    <p className="max-w-xl text-xs leading-relaxed text-muted-foreground">
                      {mod.description}
                    </p>
                    {isGloballyDisabled ? (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400 italic">
                        Este módulo foi desativado nas configurações gerais da igreja e não terá efeito até ser reativado.
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2 sm:shrink-0 sm:pt-0">
                  <span className="text-xs text-muted-foreground sm:hidden">
                    {isChecked ? "Módulo ativo" : "Módulo inativo"}
                  </span>
                  {canManage ? (
                    <Switch
                      checked={isChecked}
                      disabled={isPending || isGloballyDisabled}
                      onCheckedChange={(checked) =>
                        handleToggle(mod.key, checked)
                      }
                      aria-label={`Ativar módulo ${mod.name}`}
                    />
                  ) : (
                    <Badge
                      variant={isChecked ? "default" : "outline"}
                      className="text-xs"
                    >
                      {isChecked ? "Ativado" : "Inativo"}
                    </Badge>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
