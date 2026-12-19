"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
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
import type { DepartmentRecord } from "@/lib/departments";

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
  departments: DepartmentRecord[];
  assignments: ScheduleAssignment[];
  currentUserId: string;
  isAdmin: boolean;
  unavailablePeopleMap?: Record<
    string,
    { isBlocked: boolean; reason?: string | null }
  >;
}) {
  const tabsContext = useContext(EventTabsContext);
  const [assignments, setAssignments] =
    useState<ScheduleAssignment[]>(initialAssignments);
  const [previousInitial, setPreviousInitial] = useState(initialAssignments);

  if (initialAssignments !== previousInitial) {
    setPreviousInitial(initialAssignments);
    setAssignments(initialAssignments);
    tabsContext?.setLiveCoveredFunctions(
      new Set(initialAssignments.map((assignment) => assignment.functionId))
        .size,
    );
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

  const updateAssignments = useCallback(
    (updater: (current: ScheduleAssignment[]) => ScheduleAssignment[]) => {
      setAssignments((current) => {
        const next = updater(current);
        tabsContext?.setLiveCoveredFunctions(
          new Set(next.map((assignment) => assignment.functionId)).size,
        );
        return next;
      });
    },
    [tabsContext],
  );

  const addAssignment = (assignment: ScheduleAssignment) => {
    updateAssignments((current) => [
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
    updateAssignments((current) =>
      current.filter((assignment) => assignment.id !== assignmentId),
    );
  };

  const restoreAssignment = (assignment: ScheduleAssignment) => {
    updateAssignments((current) =>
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
  defaultTab,
  plan,
  teams,
  planItemsCount,
  eventId,
  totalFunctions: initialTotalFunctions,
  coveredFunctions: initialCoveredFunctions,
  departments,
  assignments,
  currentUserId,
  isAdmin,
  unavailablePeopleMap,
}: {
  defaultTab: "order" | "teams";
  plan?: ReactNode;
  teams?: ReactNode;
  planItemsCount: number;
  eventId: string;
  totalFunctions?: number;
  coveredFunctions?: number;
  departments?: DepartmentRecord[];
  assignments?: ScheduleAssignment[];
  currentUserId?: string;
  isAdmin?: boolean;
  unavailablePeopleMap?: Record<
    string,
    { isBlocked: boolean; reason?: string | null }
  >;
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

  const totalFunctions =
    initialTotalFunctions ??
    (departments
      ? departments.reduce(
          (total, department) => total + department.functions.length,
          0,
        )
      : 0);
  const baseCoveredFunctions =
    initialCoveredFunctions ??
    (assignments
      ? new Set(assignments.map((assignment) => assignment.functionId)).size
      : 0);
  const coveredFunctions = liveCoveredFunctions ?? baseCoveredFunctions;

  const fallbackTeamsContent =
    departments && assignments && currentUserId !== undefined && isAdmin !== undefined ? (
      <EventTeamsPanel
        eventId={eventId}
        departments={departments}
        assignments={assignments}
        currentUserId={currentUserId}
        isAdmin={isAdmin}
        unavailablePeopleMap={unavailablePeopleMap}
      />
    ) : null;

  const resolvedTeams = teams ?? fallbackTeamsContent;

  const prefetch = useRef<ReturnType<typeof scheduleTeamPrefetch> | null>(null);
  const needsTeams = activeTab === "order" && !resolvedTeams;
  useEffect(() => {
    if (!needsTeams) return;
    const task = scheduleTeamPrefetch(router, buildEventTabHref(eventId, "teams"));
    prefetch.current = task;
    return () => {
      task.stop();
      prefetch.current = null;
    };
  }, [eventId, needsTeams, router]);

  const handleTabChange = (nextValue: string) => {
    const nextTab: "order" | "teams" =
      nextValue === "teams" ? "teams" : "order";
    prefetch.current?.stop();
    setActiveTab(nextTab);

    const hasTargetContent =
      nextTab === "order" ? Boolean(plan) : Boolean(resolvedTeams);

    if (!hasTargetContent) {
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
          {resolvedTeams ?? <TeamsTabSkeleton />}
        </TabsContent>
      </Tabs>
    </EventTabsContext.Provider>
  );
}
