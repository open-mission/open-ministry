"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { SearchIcon, XIcon } from "lucide-react";

import { DepartmentCoverageBoard } from "@/components/events/department-coverage";
import { PastEventsSheet } from "@/components/events/past-events-sheet";
import { ScheduleList } from "@/components/events/schedule-list";
import type { ScheduleSummary } from "@/components/schedules/schedule-summary";
import { SchedulesGrid } from "@/components/schedules/schedules-grid";
import {
  buildSchedulesHref,
  parseSchedulesFilters,
} from "@/components/schedules/schedules-url";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  coverageCounts,
  filterEvents,
  type CoverageFilter,
  type DepartmentCoverage,
} from "@/lib/events-pure";
import { cn } from "@/lib/utils";

type DepartmentOption = {
  id: string;
  name: string;
};

const coverageOptions: {
  value: CoverageFilter;
  label: string;
  countKey: "attention" | "complete" | "all";
}[] = [
  { value: "attention", label: "Precisam de atenção", countKey: "attention" },
  { value: "complete", label: "Completas", countKey: "complete" },
  { value: "all", label: "Todas", countKey: "all" },
];

/**
 * Resultados e filtros da tela de Escalas. Os dados já autorizados chegam
 * resumidos do servidor e passam a ser filtrados no cliente, sincronizando o
 * estado com a URL via History API nativa (sem roundtrip RSC por filtro).
 */
export function SchedulesResults({
  upcoming,
  past,
  departments,
  coverageBoard,
}: {
  upcoming: ScheduleSummary[];
  past: ScheduleSummary[];
  departments: DepartmentOption[];
  coverageBoard: DepartmentCoverage[];
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { coverage, departmentId, query } = parseSchedulesFilters(searchParams);
  const [term, setTerm] = useState(query);
  const [prevQuery, setPrevQuery] = useState(query);

  if (query !== prevQuery) {
    setPrevQuery(query);
    setTerm(query);
  }

  const updateParams = useCallback(
    (
      patch: Record<string, string | undefined>,
      options?: { replace?: boolean },
    ) => {
      const currentSearch = window.location.search;
      const href = buildSchedulesHref(pathname, currentSearch, patch);

      if (href === `${pathname}${currentSearch}`) {
        return;
      }

      if (options?.replace) {
        window.history.replaceState(null, "", href);
      } else {
        window.history.pushState(null, "", href);
      }
    },
    [pathname],
  );

  useEffect(() => {
    if (term === query) {
      return;
    }

    const timeout = window.setTimeout(() => {
      updateParams({ q: term.trim() || undefined }, { replace: true });
    }, 300);

    return () => window.clearTimeout(timeout);
  }, [term, query, updateParams]);

  const counts = coverageCounts(upcoming);
  const filteredUpcoming = filterEvents(upcoming, {
    coverage,
    departmentId,
    query,
  });
  const hasExtraFilters = Boolean(departmentId || query);
  const pendingQuery = term.trim() || undefined;

  const applySearch = (patch: Record<string, string | undefined>) => {
    updateParams({ ...patch, q: pendingQuery });
  };

  const clearExtraFilters = () => {
    setTerm("");
    updateParams({ department: undefined, q: undefined });
  };

  const handleShowAllClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    event.preventDefault();
    setTerm("");
    updateParams({ coverage: "all", department: undefined, q: undefined });
  };

  return (
    <>
      <div className="hidden md:block">
        <SchedulesGrid events={filteredUpcoming} />
      </div>

      <DepartmentCoverageBoard
        departments={coverageBoard}
        eventsCount={upcoming.length}
      />

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-heading text-2xl tracking-tight">
              Próximas escalas
            </h2>
            <p className="text-xs text-muted-foreground">
              {upcoming.length === 0
                ? "nenhum encontro futuro"
                : filteredUpcoming.length === upcoming.length
                  ? upcoming.length === 1
                    ? "1 encontro futuro"
                    : `${upcoming.length} encontros futuros`
                  : `${filteredUpcoming.length} de ${upcoming.length} encontros`}
            </p>
          </div>

          <PastEventsSheet count={past.length}>
            <ScheduleList events={past} past />
          </PastEventsSheet>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="group"
            aria-label="Filtrar escalas"
            className="flex flex-wrap gap-1 rounded-lg bg-muted p-1"
          >
            {coverageOptions.map((option) => {
              const active = coverage === option.value;
              const count = counts[option.countKey];

              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => applySearch({ coverage: option.value })}
                  className={cn(
                    "inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-[0.8125rem] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:text-sm",
                    active
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                  <span
                    className={cn(
                      "inline-flex min-w-5 items-center justify-center rounded-full px-1 text-[0.7rem] font-semibold",
                      active
                        ? "bg-primary/10 text-primary"
                        : "bg-background/70 text-muted-foreground",
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <SearchIcon
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder="Buscar escala por encontro"
                aria-label="Buscar encontros"
                className="h-9 w-full pl-8 sm:w-56 [&::-webkit-search-cancel-button]:appearance-none"
              />
            </div>

            {departments.length > 0 ? (
              <NativeSelect
                value={departmentId ?? ""}
                onChange={(event) =>
                  applySearch({
                    department: event.target.value || undefined,
                  })
                }
                aria-label="Filtrar por departamento"
                className="w-full sm:w-56 [&_select]:h-9"
              >
                <NativeSelectOption value="">
                  Todos os departamentos
                </NativeSelectOption>
                {departments.map((department) => (
                  <NativeSelectOption key={department.id} value={department.id}>
                    {department.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            ) : null}

            {hasExtraFilters ? (
              <button
                type="button"
                onClick={clearExtraFilters}
                className="inline-flex h-9 items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <XIcon className="size-3.5" />
                Limpar
              </button>
            ) : null}
          </div>
        </div>

        {upcoming.length === 0 ? (
          <div className="rounded-xl border border-dashed px-6 py-10 text-center">
            <p className="text-sm font-medium">
              Nenhum encontro futuro publicado
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Quando um culto ou evento for marcado, as próximas escalas
              aparecem aqui.
            </p>
          </div>
        ) : filteredUpcoming.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-10 text-center">
            <p className="text-sm font-medium">
              Nenhuma escala com estes filtros
            </p>
            <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
              {coverage === "attention"
                ? "Todas as escalas dos próximos encontros estão completas."
                : "Ajuste a busca ou o departamento para ver outras escalas."}
            </p>
            {coverage !== "all" || departmentId || query ? (
              <Button asChild variant="outline" size="sm">
                <Link href="/schedules?coverage=all" onClick={handleShowAllClick}>
                  Ver todas as escalas
                </Link>
              </Button>
            ) : null}
          </div>
        ) : (
          <ScheduleList events={filteredUpcoming} />
        )}
      </section>
    </>
  );
}
