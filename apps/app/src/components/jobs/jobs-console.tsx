"use client";

import { useState, useTransition } from "react";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  ClockIcon,
  DownloadIcon,
  FileTextIcon,
  LayersIcon,
  Loader2Icon,
  RefreshCwIcon,
  Trash2Icon,
} from "lucide-react";

import type { BackgroundJobRecord } from "@/lib/jobs/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StandardEmptyState } from "@/components/ui/empty-state";
import { toastActionError } from "@/components/ui/feedback-toast";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiV1Error, getApiV1ErrorMessage } from "@/lib/api-v1/client";
import {
  deleteJobV1,
  listJobsV1,
  retryJobV1,
} from "@/lib/api-v1/operations-endpoints";

type JobsConsoleProps = {
  initialJobs: BackgroundJobRecord[];
};

const BACKGROUND_JOBS_QUERY_KEY = ["background-jobs"] as const;

type BackgroundJobsQueryData = {
  jobs: BackgroundJobRecord[];
};

export function JobsConsole({ initialJobs }: JobsConsoleProps) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<"all" | "active" | "completed" | "failed">("all");
  const [isPending, startTransition] = useTransition();

  const { data, isFetching, refetch } = useQuery<BackgroundJobsQueryData>({
    queryKey: BACKGROUND_JOBS_QUERY_KEY,
    queryFn: async () => {
      const res = await listJobsV1({ limit: 50 });
      const mapped: BackgroundJobRecord[] = (res.data ?? []).map((job) => ({
        id: job.id,
        organizationId: job.organizationId,
        createdById: null,
        type: job.type as BackgroundJobRecord["type"],
        title: job.title,
        status: job.status,
        progress: job.progress,
        payload: null,
        result: job.downloadUrl ? { downloadUrl: job.downloadUrl } : null,
        error: job.error,
        createdAt: new Date(job.createdAt),
        startedAt: job.status === "processing" ? new Date(job.updatedAt) : null,
        updatedAt: new Date(job.updatedAt),
        completedAt: job.status === "completed" ? new Date(job.updatedAt) : null,
      }));
      return { jobs: mapped };
    },
    initialData: { jobs: initialJobs },
    placeholderData: keepPreviousData,
    staleTime: 15 * 1000,
    refetchInterval: (query) =>
      query.state.data?.jobs?.some(
        (j) => j.status === "pending" || j.status === "processing",
      )
        ? 3000
        : false,
  });

  const jobs = data?.jobs ?? initialJobs;

  const handleRefresh = () => {
    startTransition(async () => {
      const result = await refetch();
      if (!result.error) {
        toast.success("Lista de tarefas atualizada.");
      }
    });
  };

  const handleRetry = (jobId: string) => {
    startTransition(async () => {
      try {
        await retryJobV1(jobId);
      } catch (error) {
        if (error instanceof ApiV1Error && error.status === 409) {
          toast.error(
            "Só é possível repetir tarefas que falharam. Atualize a lista.",
          );
          return;
        }
        toastActionError({
          message: "Não foi possível repetir a tarefa.",
          description: getApiV1ErrorMessage(error),
          onRetry: () => handleRetry(jobId),
        });
        return;
      }
      toast.success("Tarefa reiniciada na fila!");
      await queryClient.invalidateQueries({
        queryKey: BACKGROUND_JOBS_QUERY_KEY,
      });
    });
  };

  const handleDelete = (jobId: string) => {
    startTransition(async () => {
      const previous = queryClient.getQueryData<BackgroundJobsQueryData>(
        BACKGROUND_JOBS_QUERY_KEY,
      );
      queryClient.setQueryData<BackgroundJobsQueryData>(
        BACKGROUND_JOBS_QUERY_KEY,
        (current) => ({
          jobs: (current?.jobs ?? jobs).filter((j) => j.id !== jobId),
        }),
      );
      try {
        await deleteJobV1(jobId);
        toast.success("Tarefa removida.");
      } catch (error) {
        if (previous) {
          queryClient.setQueryData(BACKGROUND_JOBS_QUERY_KEY, previous);
        }
        toastActionError({
          message: "Não foi possível remover a tarefa.",
          description: getApiV1ErrorMessage(error),
          onRetry: () => handleDelete(jobId),
        });
      }
    });
  };

  const filteredJobs = jobs.filter((job) => {
    if (filter === "active")
      return job.status === "pending" || job.status === "processing";
    if (filter === "completed") return job.status === "completed";
    if (filter === "failed") return job.status === "failed";
    return true;
  });

  const activeCount = jobs.filter(
    (j) => j.status === "pending" || j.status === "processing",
  ).length;
  const completedCount = jobs.filter((j) => j.status === "completed").length;
  const failedCount = jobs.filter((j) => j.status === "failed").length;

  return (
    <div className="space-y-6">
      {/* Controls & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Tabs
          value={filter}
          onValueChange={(val) =>
            setFilter(val as "all" | "active" | "completed" | "failed")
          }
          className="w-full sm:w-auto"
        >
          <TabsList className="grid grid-cols-4 w-full sm:w-auto h-9">
            <TabsTrigger value="all" className="text-xs">
              Todas ({jobs.length})
            </TabsTrigger>
            <TabsTrigger value="active" className="text-xs gap-1">
              Ativas
              {activeCount > 0 ? (
                <span className="flex size-4 items-center justify-center rounded-full bg-primary/20 text-[11px] font-bold text-primary">
                  {activeCount}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="completed" className="text-xs">
              Concluídas ({completedCount})
            </TabsTrigger>
            <TabsTrigger value="failed" className="text-xs">
              Falhas ({failedCount})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <Button
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={isPending || isFetching}
          className="gap-1.5 h-9 shrink-0 self-end sm:self-auto"
        >
          <RefreshCwIcon
            className={`size-3.5 ${isPending || isFetching ? "animate-spin" : ""}`}
          />
          <span>Atualizar</span>
        </Button>
      </div>

      {/* Jobs List */}
      {filteredJobs.length === 0 ? (
        <StandardEmptyState
          variant={filter === "all" ? "first-time" : "filtered"}
          icon={<LayersIcon className="size-6" aria-hidden="true" />}
          title="Nenhuma tarefa nesta visualização"
          description="Quando você solicitar a exportação de cronogramas em segundo plano ou outras rotinas assíncronas, o progresso aparecerá aqui."
        />
      ) : (
        <div className="space-y-3">
          {filteredJobs.map((job) => {
            const isProcessing = job.status === "processing";
            const isPendingStatus = job.status === "pending";
            const isCompleted = job.status === "completed";
            const isFailed = job.status === "failed";

            return (
              <Card
                key={job.id}
                className={`overflow-hidden transition-all ${
                  isProcessing
                    ? "border-primary/50 shadow-xs"
                    : isFailed
                      ? "border-destructive/30"
                      : ""
                }`}
              >
                <CardContent className="p-4 sm:p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    {/* Job Details */}
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground mt-0.5">
                        <FileTextIcon className="size-5 text-primary" />
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-bold text-foreground truncate">
                            {job.title}
                          </h4>

                          {/* Status Badge */}
                          {isPendingStatus ? (
                            <Badge
                              variant="outline"
                              className="gap-1 border-amber-300 text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300 text-[11px]"
                            >
                              <ClockIcon className="size-3" />
                              Pendente
                            </Badge>
                          ) : null}

                          {isProcessing ? (
                            <Badge
                              variant="outline"
                              className="gap-1 border-sky-300 text-sky-700 bg-sky-50 dark:bg-sky-950/40 dark:text-sky-300 text-[11px]"
                            >
                              <Loader2Icon className="size-3 animate-spin" />
                              Processando ({job.progress}%)
                            </Badge>
                          ) : null}

                          {isCompleted ? (
                            <Badge
                              variant="outline"
                              className="gap-1 border-emerald-300 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300 text-[11px]"
                            >
                              <CheckCircle2Icon className="size-3" />
                              Concluído
                            </Badge>
                          ) : null}

                          {isFailed ? (
                            <Badge
                              variant="destructive"
                              className="gap-1 text-[11px]"
                            >
                              <AlertCircleIcon className="size-3" />
                              Falhou
                            </Badge>
                          ) : null}
                        </div>

                        <p className="text-xs text-muted-foreground">
                          Criada em{" "}
                          {new Date(job.createdAt).toLocaleString("pt-BR", {
                            day: "2-digit",
                            month: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>

                        {/* Error message if failed */}
                        {isFailed && job.error ? (
                          <p className="text-xs font-medium text-destructive mt-1 bg-destructive/10 p-2 rounded-md">
                            {job.error}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {isCompleted && job.result?.downloadUrl ? (
                        <Button
                          asChild
                          size="sm"
                          variant="default"
                          className="gap-1.5 h-8 text-xs font-medium"
                        >
                          <a href={job.result.downloadUrl} download>
                            <DownloadIcon className="size-3.5" />
                            <span>Baixar arquivo</span>
                          </a>
                        </Button>
                      ) : null}

                      {isFailed ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRetry(job.id)}
                          disabled={isPending}
                          className="gap-1.5 h-8 text-xs"
                        >
                          <RefreshCwIcon className="size-3.5" />
                          <span>Tentar novamente</span>
                        </Button>
                      ) : null}

                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDelete(job.id)}
                        disabled={isPending || isProcessing}
                        className="size-8 p-0 text-muted-foreground hover:text-destructive"
                        title="Remover tarefa"
                      >
                        <Trash2Icon className="size-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* Progress bar */}
                  {isProcessing || isPendingStatus ? (
                    <div className="mt-3">
                      <Progress value={job.progress} className="h-1.5" />
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
