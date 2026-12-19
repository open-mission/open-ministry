"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { getQueryClient } from "@/components/providers/query-provider";
import { type TeamScope, teamOptions, teamAccessDenied } from "./event-team-query";
import { scheduleTeamPrefetch } from "./event-team-prefetch";
import { useRouter } from "next/navigation";
import {
  ClipboardListIcon,
  ClockIcon,
  UsersIcon,
} from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  ScheduleEditor,
  type ScheduleAssignment,
} from "@/features/events/components/schedule-editor";
import type { EventTeamsData } from "@openministry/core";

type EventTabsContextValue = {
  setLiveCoveredFunctions: (count: number | null) => void;
};

const EventTabsContext = createContext<EventTabsContextValue | null>(null);

function buildEventTabHref(eventId: string, nextTab: "order" | "teams") {
  const params = new URLSearchParams(
    typeof window !== "undefined" ? window.location.search : "",
  );

  if (nextTab === "teams") {
    params.set("tab", "teams");
  } else {
    params.delete("tab");
  }

  const query = params.toString();
  return query ? `/events/${eventId}?${query}` : `/events/${eventId}`;
}

export function PlanTabSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Carregando cronograma do culto"
      className="space-y-6"
    >
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-5 w-44 rounded bg-editorial-skeleton" />
          <Skeleton className="h-3.5 w-60 rounded bg-editorial-skeleton" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-32 rounded-lg bg-editorial-skeleton" />
          <Skeleton className="h-9 w-28 rounded-lg bg-editorial-skeleton" />
        </div>
      </div>

      <div className="space-y-2.5">
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            className="flex items-center justify-between gap-4 rounded-xl border bg-card p-4"
          >
            <div className="flex items-center gap-3">
              <Skeleton className="h-4 w-12 rounded bg-editorial-skeleton" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-48 rounded bg-editorial-skeleton" />
                <Skeleton className="h-3 w-32 rounded bg-editorial-skeleton" />
              </div>
            </div>
            <Skeleton className="h-6 w-20 rounded-md bg-editorial-skeleton" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function TeamsTabSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Carregando escala e equipes"
      className="space-y-4"
    >
      <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-baseline sm:justify-between">
        <Skeleton className="h-7 w-44 rounded-lg bg-editorial-skeleton" />
        <Skeleton className="h-4 w-64 rounded bg-editorial-skeleton" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1].map((index) => (
          <div
            key={index}
            className="space-y-4 rounded-xl border bg-card p-5"
          >
            <div className="space-y-2">
              <Skeleton className="h-5 w-40 rounded bg-editorial-skeleton" />
              <Skeleton className="h-3.5 w-52 rounded bg-editorial-skeleton" />
            </div>
            <div className="space-y-3">
              <Skeleton className="h-10 w-full rounded-lg bg-editorial-skeleton" />
              <Skeleton className="h-10 w-full rounded-lg bg-editorial-skeleton" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function EventTeamsPanel({
  eventId,
  departments,
  assignments: initialAssignments,
  currentUserId,
  isAdmin,
  unavailablePeopleMap,
}: {
  eventId: string;
  departments: EventTeamsData["departments"];
  assignments: readonly ScheduleAssignment[];
  currentUserId: string;
  isAdmin: boolean;
  unavailablePeopleMap?: Record<
    string,
    { isBlocked: boolean; reason?: string | null }
  >;
}) {
  const setCoverage = useContext(EventTabsContext)?.setLiveCoveredFunctions;
  const [assignments, setAssignments] =
    useState<readonly ScheduleAssignment[]>(initialAssignments);
  const [previousInitial, setPreviousInitial] = useState(initialAssignments);

  if (initialAssignments !== previousInitial) {
    setPreviousInitial(initialAssignments);
    setAssignments(initialAssignments);
  }

  const totalFunctions = departments.reduce(
    (total, department) => total + department.functions.length,
    0,
  );
  const coveredFunctions = new Set(
    assignments.map((assignment) => assignment.functionId),
  ).size;
  const peopleCount = new Set(
    assignments.map((assignment) => assignment.personId),
  ).size;

  useEffect(() => {
    setCoverage?.(coveredFunctions);
  }, [coveredFunctions, setCoverage]);

  const addAssignment = (assignment: ScheduleAssignment) => {
    setAssignments((current) => [
      ...current.filter(
        (item) =>
          !(
            item.departmentId === assignment.departmentId &&
            item.functionId === assignment.functionId &&
            item.personId === assignment.personId
          ),
      ),
      assignment,
    ]);
  };

  const removeAssignment = (assignmentId: string) => {
    setAssignments((current) =>
      current.filter((assignment) => assignment.id !== assignmentId),
    );
  };

  const restoreAssignment = (assignment: ScheduleAssignment) => {
    setAssignments((current) =>
      current.some((item) => item.id === assignment.id)
        ? current
        : [...current, assignment],
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
        <h2 className="font-heading text-2xl tracking-tight">
          Equipes e funções
        </h2>
        <span
          className="text-[0.8125rem] text-muted-foreground"
          title="Uma função é considerada coberta quando tem pelo menos 1 pessoa escalada."
        >
          {totalFunctions === 0
            ? "Sem funções definidas"
            : `${coveredFunctions} de ${totalFunctions} funções com pelo menos 1 pessoa · ${peopleCount} ${
                peopleCount === 1 ? "pessoa escalada" : "pessoas escaladas"
              }`}
        </span>
      </div>

      {departments.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-10 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <ClipboardListIcon className="size-5" />
          </span>
          <div className="max-w-md space-y-1">
            <p className="text-sm font-medium">
              Nenhum departamento atuando
            </p>
            <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">
              {isAdmin
                ? "Edite o evento para escolher os departamentos. Depois, volte aqui para escalar as pessoas em cada função."
                : "A liderança ainda não definiu os departamentos deste evento."}
            </p>
          </div>
        </div>
      ) : (
        <ScheduleEditor
          eventId={eventId}
          departments={departments}
          assignments={assignments}
          currentUserId={currentUserId}
          isAdmin={isAdmin}
          unavailablePeopleMap={unavailablePeopleMap}
          onAddAssignment={addAssignment}
          onRemoveAssignment={removeAssignment}
          onRestoreAssignment={restoreAssignment}
        />
      )}
    </div>
  );
}

export function EventTabs({
  teamScope,
  defaultTab,
  plan,
  teams,
  planItemsCount,
  eventId,
  totalFunctions: initialTotalFunctions,
  coveredFunctions: initialCoveredFunctions,
}: {
  teamScope?: TeamScope;
  defaultTab: "order" | "teams";
  plan?: ReactNode;
  teams?: ReactNode;
  planItemsCount: number;
  eventId: string;
  totalFunctions?: number;
  coveredFunctions?: number;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"order" | "teams">(defaultTab);
  const [prevDefaultTab, setPrevDefaultTab] = useState(defaultTab);
  const [liveCoveredFunctions, setLiveCoveredFunctions] = useState<
    number | null
  >(null);
  const [prevInitialCovered, setPrevInitialCovered] = useState(
    initialCoveredFunctions,
  );

  if (defaultTab !== prevDefaultTab) {
    setPrevDefaultTab(defaultTab);
    setActiveTab(defaultTab);
  }

  if (initialCoveredFunctions !== prevInitialCovered) {
    setPrevInitialCovered(initialCoveredFunctions);
    setLiveCoveredFunctions(null);
  }

  const totalFunctions = initialTotalFunctions ?? 0;
  const coveredFunctions = liveCoveredFunctions ?? initialCoveredFunctions ?? 0;
  const prefetch = useRef<ReturnType<typeof scheduleTeamPrefetch> | null>(null);
  const needsTeams = activeTab === "order" && !teams;
  useEffect(() => {
    if (!needsTeams || !teamScope) return;
    const task = scheduleTeamPrefetch(() => {
      void getQueryClient().prefetchQuery(teamOptions(teamScope, eventId));
    });
    prefetch.current = task;
    return () => {
      task.stop();
      prefetch.current = null;
    };
  }, [eventId, needsTeams, teamScope]);

  const handleTabChange = (nextValue: string) => {
    const nextTab: "order" | "teams" =
      nextValue === "teams" ? "teams" : "order";
    prefetch.current?.stop();
    setActiveTab(nextTab);

    const hasTargetContent =
      nextTab === "order" ? Boolean(plan) : Boolean(teams);

    if (teamScope && (nextTab === "teams" || hasTargetContent)) {
      window.history.replaceState(null, "", buildEventTabHref(eventId, nextTab));
    } else if (!hasTargetContent) {
      startTransition(() => {
        router.replace?.(buildEventTabHref(eventId, nextTab), {
          scroll: false,
        });
      });
    }
  };

  return (
    <EventTabsContext.Provider value={{ setLiveCoveredFunctions }}>
      <Tabs
        value={activeTab}
        onValueChange={handleTabChange}
        className="space-y-6"
      >
        <TabsList className="grid h-11 w-full grid-cols-2 items-stretch rounded-xl bg-muted p-1 group-data-horizontal/tabs:h-11 sm:inline-flex sm:w-fit">
          <TabsTrigger
            value="order"
            className="flex h-9 items-center justify-center gap-1.5 px-2.5 text-[0.8125rem] sm:gap-2 sm:px-3 sm:text-sm"
          >
            <ClockIcon className="size-4 shrink-0" />
            <span className="truncate sm:hidden">Cronograma</span>
            <span className="hidden truncate sm:inline">
              Cronograma do Culto
            </span>
            {planItemsCount > 0 ? (
              <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-primary/10 px-1 text-[11px] font-semibold text-primary">
                {planItemsCount}
              </span>
            ) : null}
          </TabsTrigger>

          <TabsTrigger
            value="teams"
            onMouseEnter={() => prefetch.current?.warm()}
            onFocus={() => prefetch.current?.warm()}
            className="flex h-9 items-center justify-center gap-1.5 px-2.5 text-[0.8125rem] sm:gap-2 sm:px-3 sm:text-sm"
          >
            <UsersIcon className="size-4 shrink-0" />
            <span className="truncate sm:hidden">Escala</span>
            <span className="hidden truncate sm:inline">Escala &amp; Equipes</span>
            {totalFunctions > 0 ? (
              <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-muted-foreground/15 px-1 text-[11px] font-semibold text-muted-foreground">
                {coveredFunctions}/{totalFunctions}
              </span>
            ) : null}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="order">{plan ?? <PlanTabSkeleton />}</TabsContent>

        <TabsContent value="teams">
          {teams ?? (teamScope && activeTab === "teams" ? (
            <EventTeamQuery scope={teamScope} eventId={eventId} />
          ) : <TeamsTabSkeleton />)}
        </TabsContent>
      </Tabs>
    </EventTabsContext.Provider>
  );
}

export function EventTeamQuery({ scope, eventId }: { scope: TeamScope; eventId: string }) {
  const query = useQuery(teamOptions(scope, eventId));
  const denied = teamAccessDenied(query.error);
  if (denied || (!query.data && (query.isError || query.isPaused))) {
    return (
      <div role="alert" className="space-y-3 text-sm text-santuario-tinta">
        <p>{denied ? "Você não tem acesso a esta escala."
          : query.isPaused ? "Conecte-se à internet para carregar a escala."
          : "Não foi possível carregar a escala."}</p>
        {!denied && <Button variant="outline" onClick={() => void query.refetch()}>
          Tentar novamente
        </Button>}
      </div>
    );
  }
  if (!query.data) return <TeamsTabSkeleton />;
  return (
    <>
      {(query.isError || query.isPaused) && (
        <p role="status" className="text-sm text-santuario-tinta-suave">
          A escala pode estar desatualizada.
          <Button variant="link" onClick={() => void query.refetch()}>Atualizar</Button>
        </p>
      )}
      <EventTeamsPanel eventId={eventId} {...query.data} />
    </>
  );
}
